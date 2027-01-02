package com.transportplatform.tms.features.readiness;

import static org.junit.jupiter.api.Assertions.*;
import tools.jackson.databind.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.http.MediaType;
import org.springframework.http.*;
import org.springframework.test.context.*;
import org.springframework.test.context.jdbc.Sql;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT, properties={
    "app.bootstrap.platform-admin.enabled=false", "app.dev-seed.enabled=true",
    // This fixture tests optional MFA enrollment/disable; mandatory MFA has its own HTTP regression suite.
    "app.auth.require-mfa-for-privileged-accounts=false", "app.email.enabled=false", "app.push.enabled=false",
    "app.security.jwt.secret=isolated-workflow-tests-only-secret-12345678901234567890",
    "app.security.auth-rate-limit.login-max-requests=100",
    "app.security.mfa-encryption-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="})
@AutoConfigureTestRestTemplate
@ActiveProfiles("dev")
@Testcontainers
@Sql("/review/compliance-fixture.sql")
class ProductionWorkflowMySqlTest {
    static final java.nio.file.Path DRIVER_FILES=tempFiles("driver");
    static final java.nio.file.Path VEHICLE_FILES=tempFiles("vehicle");
    static java.nio.file.Path tempFiles(String kind) { try { return java.nio.file.Files.createTempDirectory("bakaroo-workflow-"+kind); } catch(java.io.IOException e) { throw new RuntimeException(e); } }
    @Autowired com.transportplatform.tms.features.driver.application.DriverDocumentStorageService driverFiles;
    @Autowired com.transportplatform.tms.features.vehicle.application.VehicleDocumentStorageService vehicleFiles;
    @BeforeEach void attachSyntheticComplianceEvidence() {
        for(String kind:List.of("driver","vehicle")) {
            for(var row:jdbc.queryForList("SELECT id,tenant_id,"+kind+"_id AS owner_id FROM "+kind+"_documents WHERE verification_status='VERIFIED' AND storage_path IS NULL")) {
                String tenant=(String)row.get("tenant_id");Long owner=((Number)row.get("owner_id")).longValue();
                var file=new org.springframework.mock.web.MockMultipartFile("file","synthetic-fixture.pdf","application/pdf","%PDF-1.4\nSYNTHETIC TEST EVIDENCE".getBytes(java.nio.charset.StandardCharsets.US_ASCII));
                String path=kind.equals("driver")?driverFiles.store(tenant,owner,file):vehicleFiles.store(tenant,owner,file);
                jdbc.update("UPDATE "+kind+"_documents SET storage_path=?,file_name=?,original_file_name='synthetic-fixture.pdf',content_type='application/pdf',document_number='TEST',issuing_authority='Test fixture',issue_date='2026-01-01' WHERE id=?",path,java.nio.file.Path.of(path).getFileName().toString(),row.get("id"));
            }
        }
    }
    @AfterAll static void removeEvidence() throws java.io.IOException { for(var root:List.of(DRIVER_FILES,VEHICLE_FILES)) try(var paths=java.nio.file.Files.walk(root)) { for(var path:paths.sorted(java.util.Comparator.reverseOrder()).toList()) java.nio.file.Files.deleteIfExists(path); } }

    @Container static final MySQLContainer<?> MYSQL=new MySQLContainer<>("mysql:8.0.45").withUrlParam("connectTimeout", "10000").withUrlParam("socketTimeout", "15000");
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) {
        r.add("app.driver-document-storage.root",DRIVER_FILES::toString);r.add("app.vehicle-document-storage.root",VEHICLE_FILES::toString);
        r.add("spring.datasource.url",MYSQL::getJdbcUrl);r.add("spring.datasource.username",MYSQL::getUsername);r.add("spring.datasource.password",MYSQL::getPassword);
    }
    @Autowired TestRestTemplate http;
    @org.springframework.boot.test.web.server.LocalServerPort int port;
    @Autowired com.transportplatform.tms.features.legal.application.LegalConsentService legalConsentService;
    @BeforeEach void acceptCurrentLegalDocumentsForDevSeedAccounts() {
        String privacyVersion=legalConsentService.currentVersion("PRIVACY_POLICY");
        String termsVersion=legalConsentService.currentVersion("TERMS_OF_USE");
        for(var user:jdbc.queryForList("SELECT id,tenant_id FROM app_users")) {
            long userId=((Number)user.get("id")).longValue();
            String tenantId=(String)user.get("tenant_id");
            jdbc.update("""
                INSERT INTO user_legal_consents
                    (app_user_id,tenant_id,document_type,document_version,accepted_at,client_platform)
                VALUES (?,?,'PRIVACY_POLICY',?,UTC_TIMESTAMP(6),'WEB')
                ON DUPLICATE KEY UPDATE accepted_at=accepted_at
                """,userId,tenantId,privacyVersion);
            jdbc.update("""
                INSERT INTO user_legal_consents
                    (app_user_id,tenant_id,document_type,document_version,accepted_at,client_platform)
                VALUES (?,?,'TERMS_OF_USE',?,UTC_TIMESTAMP(6),'WEB')
                ON DUPLICATE KEY UPDATE accepted_at=accepted_at
                """,userId,tenantId,termsVersion);
        }
    }
    @BeforeEach void boundedHttpClient() {
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10000); factory.setReadTimeout(15000);
        http.getRestTemplate().setRequestFactory(factory);
    }
    @Autowired ObjectMapper mapper;
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired com.transportplatform.tms.features.billing.application.PortalInvoiceTotals totals;
    private ResponseEntity<JsonNode> call(HttpMethod method,String path,Object body,String token,Map<String,String> extra) {
        HttpHeaders headers=new HttpHeaders();headers.setContentType(MediaType.APPLICATION_JSON);
        if(token!=null)headers.setBearerAuth(token);extra.forEach(headers::set);
        return http.exchange("http://"+System.getProperty("transport.test.host","localhost")+":"+port+"/api"+path,method,new HttpEntity<>(body,headers),JsonNode.class);
    }
    private String login(String role) {
        String email=Map.of(
                "rider", "samuelweld2018+r1t1@gmail.com",
                "guardian", "samuelweld2018+g1t1@gmail.com",
                "driver", "samuelweld2018+d1t1@gmail.com",
                "tenant.admin", "samuelweld2018+ta1t1@gmail.com",
                "billing", "samuelweld2018+ba1t1@gmail.com",
                "organization", "samuelweld2018+oc1t1@gmail.com").get(role);
        if(email==null) throw new IllegalArgumentException("No seeded account for role "+role);
        var r=call(HttpMethod.POST,"/v1/auth/login",Map.of("email",email,"password","Password123"),null,
                Map.of("X-Client-Platform",Set.of("driver","rider","guardian").contains(role)?"mobile":"web"));
        assertEquals(200,r.getStatusCode().value(),r.toString());return r.getBody().path("data").path("accessToken").asText();
    }
    @Test void riderLoginListsOwnUpcomingTripsBeforePagingAndRejectsOtherRidersDetailsAndTracking() {
        String token=login("rider");
        long rider=jdbc.queryForObject("SELECT id FROM riders WHERE email='samuelweld2018+r1t1@gmail.com'",Long.class);
        long source=jdbc.queryForObject("SELECT id FROM rides WHERE rider_id=? ORDER BY id LIMIT 1",Long.class,rider);
        String tenant=jdbc.queryForObject("SELECT tenant_id FROM riders WHERE id=?",String.class,rider);
        long otherRider=jdbc.queryForObject("SELECT id FROM riders WHERE tenant_id=? AND id<>? ORDER BY id LIMIT 1",Long.class,tenant,rider);
        String prefix="PORTAL-"+UUID.randomUUID().toString().substring(0,8)+"-";
        java.util.List<String> columns=jdbc.queryForList("SELECT column_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='rides' AND column_name<>'id' AND generation_expression='' ORDER BY ordinal_position",String.class);
        var ids=new java.util.ArrayList<Long>();
        try {
            for(int i=0;i<27;i++) {
                int index=i;
                var parameters=new java.util.ArrayList<Object>();
                String expressions=columns.stream().map(column -> {
                    Object value=switch(column) {
                        case "ride_number" -> prefix+index;
                        case "rider_id" -> index==26?otherRider:rider;
                        case "status" -> index<25?"COMPLETED":"ASSIGNED";
                        case "scheduled_pickup_at" -> java.time.LocalDateTime.of(2020,1,1,10,0).plusDays(index);
                        case "scheduled_dropoff_at" -> java.time.LocalDateTime.of(2020,1,1,11,0).plusDays(index);
                        default -> null;
                    };
                    if(value==null)return "`"+column+"`";
                    parameters.add(value);return "?";
                }).collect(java.util.stream.Collectors.joining(","));
                parameters.add(source);
                jdbc.update("INSERT INTO rides("+columns.stream().map(c->"`"+c+"`").collect(java.util.stream.Collectors.joining(","))+") SELECT "+expressions+" FROM rides WHERE id=?",parameters.toArray());
                ids.add(jdbc.queryForObject("SELECT id FROM rides WHERE ride_number=? AND tenant_id=?",Long.class,prefix+i,tenant));
            }
            var upcoming=call(HttpMethod.GET,"/portal/rider/rides?view=UPCOMING&keyword="+prefix+"&size=1",null,token,Map.of());
            assertEquals(200,upcoming.getStatusCode().value(),upcoming.toString());
            assertEquals(1,upcoming.getBody().path("data").path("totalElements").asInt());
            assertEquals(ids.get(25).longValue(),upcoming.getBody().path("data").path("items").get(0).path("id").asLong());
            var history=call(HttpMethod.GET,"/portal/rider/rides?view=HISTORY&keyword="+prefix+"&size=3&sortDirection=DESC",null,token,Map.of());
            assertEquals(25,history.getBody().path("data").path("totalElements").asInt());
            assertEquals(3,history.getBody().path("data").path("items").size());
            assertEquals(200,call(HttpMethod.GET,"/portal/rider/rides/"+ids.get(25),null,token,Map.of()).getStatusCode().value());
            for(String suffix:java.util.List.of("","/location-snapshot","/location-history","/delivery-evidence")) {
                int status=call(HttpMethod.GET,"/portal/rider/rides/"+ids.get(26)+suffix,null,token,Map.of()).getStatusCode().value();
                assertTrue(status==403 || status==404,"Other rider data must remain inaccessible: "+suffix);
            }
            assertEquals(400,call(HttpMethod.GET,"/portal/rider/rides?view=INVALID",null,token,Map.of()).getStatusCode().value());
        } finally { jdbc.update("DELETE FROM rides WHERE tenant_id=? AND ride_number LIKE ?",tenant,prefix+"%"); }
    }

    @Test void tripContactsAreSharedOnlyWithAuthorizedParticipants() {
        String riderToken=login("rider"),guardianToken=login("guardian"),driverToken=login("driver");
        long trip=jdbc.queryForObject("SELECT id FROM rides WHERE ride_number='RIDE-TODAY-001'",Long.class);
        for(String token:java.util.List.of(riderToken,guardianToken)) {
            var response=call(HttpMethod.GET,"/portal/rider/rides/"+trip,null,token,Map.of());
            assertEquals(200,response.getStatusCode().value(),response.toString());
            var data=response.getBody().path("data");
            assertEquals("James Wilson",data.path("driverName").asText());
            assertEquals("404-555-0111",data.path("driverPhone").asText());
        }
        var response=call(HttpMethod.GET,"/portal/driver/rides/"+trip,null,driverToken,Map.of());
        assertEquals(200,response.getStatusCode().value(),response.toString());
        var data=response.getBody().path("data");
        assertEquals("Evelyn Carter",data.path("riderName").asText());
        assertEquals("404-555-0121",data.path("riderPhone").asText());
        assertEquals("Olivia Carter",data.path("guardianName").asText());
        assertEquals("404-555-0122",data.path("guardianPhone").asText());
        long other=jdbc.queryForObject("SELECT id FROM rides WHERE ride_number='RIDE-TODAY-002'",Long.class);
        assertEquals(403,call(HttpMethod.GET,"/portal/driver/rides/"+other,null,driverToken,Map.of()).getStatusCode().value());
        assertEquals(403,call(HttpMethod.GET,"/portal/rider/rides/"+other,null,riderToken,Map.of()).getStatusCode().value());
        Long assigned=jdbc.queryForObject("SELECT driver_id FROM rides WHERE id=?",Long.class,trip);
        try {
            jdbc.update("UPDATE rides SET driver_id=NULL WHERE id=?",trip);
            var unassigned=call(HttpMethod.GET,"/portal/rider/rides/"+trip,null,riderToken,Map.of()).getBody().path("data");
            assertTrue(unassigned.path("driverName").isNull());
            assertTrue(unassigned.path("driverPhone").isNull());
        } finally { jdbc.update("UPDATE rides SET driver_id=? WHERE id=?",assigned,trip); }
    }

    @Test void optionalMfaAllowsUnenrolledPlatformAdminToLoadSubscriptionPlans() {
        var signed=call(HttpMethod.POST,"/v1/auth/login",Map.of("email","samuelweld2018+pa1@gmail.com","password","Password123"),null,Map.of("X-Client-Platform","web"));
        assertEquals(200,signed.getStatusCode().value(),signed.toString());
        assertFalse(signed.getBody().path("data").path("user").path("mfaEnrollmentRequired").asBoolean());
        String token=signed.getBody().path("data").path("accessToken").asText();
        assertEquals(200,call(HttpMethod.GET,"/platform/subscription-plans",null,token,Map.of()).getStatusCode().value());
        var status=call(HttpMethod.GET,"/v1/auth/mfa",null,token,Map.of());
        assertFalse(status.getBody().path("data").path("required").asBoolean());
        assertFalse(status.getBody().path("data").path("enabled").asBoolean());
    }

    @Test void committedSubscriptionChangesBlockLoginAndExistingAccessTokens() {
        String token=login("tenant.admin");
        String tenant="demo-metro-mobility-000000000001";
        Long id=jdbc.queryForObject("SELECT id FROM tenant_subscriptions WHERE tenant_id=? ORDER BY effective_start_date DESC,id DESC LIMIT 1",Long.class,tenant);
        var date=jdbc.queryForObject("SELECT renewal_date FROM tenant_subscriptions WHERE id=?",java.sql.Date.class,id);
        assertEquals(200,call(HttpMethod.GET,"/company/drivers",null,token,Map.of()).getStatusCode().value());
        try {
            jdbc.update("UPDATE tenant_subscriptions SET status='SUSPENDED' WHERE id=?",id);
            assertEquals(403,call(HttpMethod.GET,"/company/drivers",null,token,Map.of()).getStatusCode().value());
            assertEquals(403,call(HttpMethod.POST,"/v1/auth/login",Map.of("email","samuelweld2018+ta1t1@gmail.com","password","Password123"),null,Map.of("X-Client-Platform","web")).getStatusCode().value());
            jdbc.update("UPDATE tenant_subscriptions SET status='ACTIVE',renewal_date=DATE_SUB(UTC_DATE(),INTERVAL 1 DAY) WHERE id=?",id);
            assertEquals(403,call(HttpMethod.GET,"/company/drivers",null,token,Map.of()).getStatusCode().value());
        } finally { jdbc.update("UPDATE tenant_subscriptions SET status='ACTIVE',renewal_date=? WHERE id=?",date,id); }
        assertEquals(200,call(HttpMethod.GET,"/company/drivers",null,token,Map.of()).getStatusCode().value());
    }

    @Test void ledgerAggregatesAllInvoicesSeparatelyByCurrencyAndScope() {
        String tenant=jdbc.queryForObject("SELECT tenant_id FROM invoices WHERE id=1",String.class);
        Long riderId=jdbc.queryForObject("SELECT rider_id FROM invoices WHERE id=1",Long.class);
        var rows=new ArrayList<Object[]>();
        for(int i=0;i<1002;i++) rows.add(new Object[]{tenant,"AGG-"+i,riderId,riderId,"USD"});
        jdbc.batchUpdate("""
            INSERT INTO invoices (tenant_id,invoice_number,bill_to_type,bill_to_id,bill_to_name_snapshot,rider_id,
                invoice_date,due_date,subtotal,tax_amount,discount_amount,total_amount,amount_paid,balance_due,
                currency,status,created_by,created_at,updated_by,updated_at)
            VALUES (?,?,'RIDER',?,'Aggregate test',?,CURRENT_DATE,CURRENT_DATE,1,0,0,1,0,1,?,'ISSUED','test',NOW(),'test',NOW())
            """,rows);
        try {
            var result=totals.calculate(tenant,riderId,null,List.of(),null);
            assertTrue(result.count()>=1002);
            assertTrue(result.balances().get("USD").compareTo(BigDecimal.valueOf(1002))>=0);
            assertFalse(result.balances().containsKey("CAD"));
            assertTrue(result.singleCurrencyBalance().compareTo(BigDecimal.valueOf(1002))>=0);
            assertEquals(0,totals.calculate(tenant,999999L,null,List.of(),null).count());
        } finally { jdbc.update("DELETE FROM invoices WHERE tenant_id=? AND invoice_number LIKE 'AGG-%'",tenant); }
    }
    @Test void simultaneousDistinctPaymentsPreserveEveryDollar() throws Exception {
        String token=login("billing");List<Long> ids=new ArrayList<>();
        for(int i=0;i<4;i++) {
            var r=call(HttpMethod.POST,"/company/payments",Map.of("invoiceId",1,"amount",1,"paymentDate",LocalDate.now().toString(),"paymentMethod","CASH","applyImmediately",false),token,Map.of("Idempotency-Key",UUID.randomUUID().toString()));
            assertEquals(201,r.getStatusCode().value(),r.toString());ids.add(r.getBody().path("data").path("id").asLong());
        }
        BigDecimal before=call(HttpMethod.GET,"/company/invoices/1",null,token,Map.of()).getBody().path("data").path("amountPaid").decimalValue();
        var barrier=new CyclicBarrier(4);
        try(var executor=Executors.newFixedThreadPool(4)) {
            var work=ids.stream().map(id -> executor.submit(() -> {barrier.await(10,TimeUnit.SECONDS);return call(HttpMethod.POST,"/company/payments/"+id+"/apply",Map.of(),token,Map.of());})).toList();
            for(var future:work)assertEquals(200,future.get(30,TimeUnit.SECONDS).getStatusCode().value());
        }
        BigDecimal after=call(HttpMethod.GET,"/company/invoices/1",null,token,Map.of()).getBody().path("data").path("amountPaid").decimalValue();
        assertEquals(0,before.add(BigDecimal.valueOf(4)).compareTo(after));
        var replay=call(HttpMethod.POST,"/company/payments/"+ids.getFirst()+"/apply",Map.of(),token,Map.of());
        assertTrue(replay.getStatusCode().is4xxClientError());
    }
    @Test void authenticatorEnrollmentIssuesSingleUseRecoveryAndRevokesOldSessions() throws Exception {
        String token=login("tenant.admin");
        var setup=call(HttpMethod.POST,"/v1/auth/mfa/setup",Map.of("password","Password123"),token,Map.of());
        assertEquals(200,setup.getStatusCode().value(),setup.toString());
        String secret=setup.getBody().path("data").path("secret").asText();
        byte[] key=decodeBase32(secret);javax.crypto.Mac mac=javax.crypto.Mac.getInstance("HmacSHA1");
        mac.init(new javax.crypto.spec.SecretKeySpec(key,"HmacSHA1"));
        byte[] hash=mac.doFinal(java.nio.ByteBuffer.allocate(8).putLong(java.time.Instant.now().getEpochSecond()/30).array());
        int offset=hash[19]&15;int number=java.nio.ByteBuffer.wrap(hash,offset,4).getInt()&0x7fffffff;
        String code=String.format(java.util.Locale.ROOT,"%06d",number%1000000);
        var activated=call(HttpMethod.POST,"/v1/auth/mfa/activate",Map.of("password","Password123","code",code),token,Map.of());
        assertEquals(200,activated.getStatusCode().value(),activated.toString());
        var recovery=activated.getBody().path("data").path("recoveryCodes");assertEquals(8,recovery.size());
        assertEquals(401,call(HttpMethod.GET,"/company/rides",null,token,Map.of()).getStatusCode().value());
        var proof=new HashMap<String,Object>();proof.put("email","samuelweld2018+ta1t1@gmail.com");proof.put("password","Password123");
        assertEquals(401,call(HttpMethod.POST,"/v1/auth/login",proof,null,Map.of()).getStatusCode().value());
        proof.put("mfaCode",recovery.get(0).asText());
        var signedIn=call(HttpMethod.POST,"/v1/auth/login",proof,null,Map.of());assertEquals(200,signedIn.getStatusCode().value(),signedIn.toString());
        assertEquals(401,call(HttpMethod.POST,"/v1/auth/login",proof,null,Map.of()).getStatusCode().value());
        String next=signedIn.getBody().path("data").path("accessToken").asText();
        assertEquals(200,call(HttpMethod.POST,"/v1/auth/mfa/disable",Map.of("password","Password123","code",recovery.get(1).asText()),next,Map.of()).getStatusCode().value());
        assertFalse(login("tenant.admin").isBlank());
    }
    private static byte[] decodeBase32(String value) {
        java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();int buffer=0,bits=0;
        for(char c:value.toCharArray()){buffer=(buffer<<5)|"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);bits+=5;if(bits>=8){bits-=8;out.write((buffer>>bits)&255);}}
        return out.toByteArray();
    }
    @Test void optionalAddressesAndProtocolErrorsAreHandled() {
        String token=login("organization");
        assertEquals(200,call(HttpMethod.GET,"/portal/organization/profile",null,token,Map.of()).getStatusCode().value());
        assertEquals(200,call(HttpMethod.GET,"/portal/organization/rides",null,token,Map.of()).getStatusCode().value());
        assertEquals(404,call(HttpMethod.GET,"/does-not-exist",null,token,Map.of()).getStatusCode().value());
    }
    @Test void roundTripCreatesIndependentReturnAndRejectsStaleEdits() {
        String token=login("tenant.admin");
        var source=call(HttpMethod.GET,"/company/rides/2",null,token,Map.of()).getBody().path("data");
        var payload=mapper.convertValue(source,new tools.jackson.core.type.TypeReference<Map<String,Object>>(){});
        String day=LocalDate.now().plusDays(20).toString();
        payload.put("tripType","ROUND_TRIP");payload.put("status","SCHEDULED");
        payload.put("riderId", jdbc.queryForObject("SELECT id FROM riders WHERE email='samuelweld2018+r1t1@gmail.com'",Long.class));
        payload.put("scheduledPickupAt",day+"T12:00:00");payload.put("scheduledDropoffAt",day+"T13:00:00");
        payload.put("returnPickupAt",day+"T15:00:00");payload.put("returnDropoffAt",day+"T16:00:00");
        var created=call(HttpMethod.POST,"/company/rides",payload,token,Map.of());assertEquals(201,created.getStatusCode().value(),created.toString());
        var outbound=created.getBody().path("data");long id=outbound.path("id").asLong();long backId=outbound.path("linkedRideId").asLong();
        assertTrue(backId>0);assertEquals("OUTBOUND",outbound.path("journeyLeg").asText());assertEquals("ONE_WAY",outbound.path("tripType").asText());
        var back=call(HttpMethod.GET,"/company/rides/"+backId,null,token,Map.of()).getBody().path("data");
        assertEquals(id,back.path("linkedRideId").asLong());assertEquals("RETURN",back.path("journeyLeg").asText());
        assertEquals(outbound.path("pickupAddressLine1"),back.path("dropoffAddressLine1"));assertEquals(day+"T15:00:00",back.path("scheduledPickupAt").asText());
        payload=mapper.convertValue(outbound,new tools.jackson.core.type.TypeReference<Map<String,Object>>(){});
        String version=outbound.path("version").asText();payload.put("internalNotes","Operator A");
        assertEquals(200,call(HttpMethod.PUT,"/company/rides/"+id,payload,token,Map.of("If-Match",version)).getStatusCode().value());
        payload.put("internalNotes","Stale operator B");
        assertEquals(409,call(HttpMethod.PUT,"/company/rides/"+id,payload,token,Map.of("If-Match",version)).getStatusCode().value());
        assertEquals("SCHEDULED",call(HttpMethod.GET,"/company/rides/"+backId,null,token,Map.of()).getBody().path("data").path("status").asText());
        String driverToken=login("driver"),riderToken=login("rider");
        long driverId=jdbc.queryForObject("SELECT id FROM drivers WHERE tenant_id=? AND email='samuelweld2018+d1t1@gmail.com'",Long.class,"demo-metro-mobility-000000000001");
        long vehicleId=jdbc.queryForObject("SELECT id FROM vehicles WHERE tenant_id=? AND vehicle_code='VEH-201'",Long.class,"demo-metro-mobility-000000000001");
        for (long leg : new long[]{id,backId}) {
            var assigned=call(HttpMethod.POST,"/company/rides/"+leg+"/assign-resources",Map.of("driverId",driverId,"vehicleId",vehicleId),token,Map.of());
            assertEquals(200,assigned.getStatusCode().value(),assigned.toString());
            var stops=call(HttpMethod.PUT,"/company/rides/"+leg+"/delivery-evidence/stops",Map.of("pickupLatitude",42,"pickupLongitude",-71,"dropoffLatitude",42.01,"dropoffLongitude",-71.01),token,Map.of());
            assertEquals(200,stops.getStatusCode().value(),stops.toString());
            assertEquals(200,call(HttpMethod.POST,"/company/rides/"+leg+"/driver-en-route",Map.of(),token,Map.of()).getStatusCode().value());
            for(String action:List.of("arrived","picked-up","dropped-off")) {
                // Existing company endpoints must reject a status-only milestone.
                assertEquals(400,call(HttpMethod.POST,"/company/rides/"+leg+"/"+action,Map.of(),token,Map.of()).getStatusCode().value());
                boolean drop=action.equals("dropped-off");
                // Advance the synthetic receipt interval without weakening the production limiter.
                jdbc.update("UPDATE driver_location_snapshots SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 6 SECOND) WHERE tenant_id=? AND driver_id=?","demo-metro-mobility-000000000001",driverId);
                var gps=call(HttpMethod.POST,"/portal/driver/rides/"+leg+"/location-snapshots",Map.of("latitude",drop?42.01:42.0,"longitude",drop?-71.01:-71.0,"accuracyMeters",5,"capturedAt",java.time.Instant.now().toString()),driverToken,Map.of());
                assertEquals(200,gps.getStatusCode().value(),gps.toString());
                var proof=call(HttpMethod.POST,"/portal/driver/rides/"+leg+"/delivery-evidence/milestones",Map.of("milestone",action.toUpperCase().replace('-','_'),"odometerMiles",drop?105:100,"mockedLocation",false),driverToken,Map.of());
                assertEquals(200,proof.getStatusCode().value(),proof.toString());
                var milestone=call(HttpMethod.POST,"/company/rides/"+leg+"/"+action,Map.of(),token,Map.of());
                assertEquals(200,milestone.getStatusCode().value(),action+": "+milestone);
            }
            assertEquals(400,call(HttpMethod.POST,"/company/rides/"+leg+"/complete",Map.of(),token,Map.of()).getStatusCode().value());
            assertEquals(400,call(HttpMethod.POST,"/portal/driver/rides/"+leg+"/actions/complete",Map.of(),driverToken,Map.of("Idempotency-Key",UUID.randomUUID().toString())).getStatusCode().value());
            var evidence=call(HttpMethod.GET,"/portal/rider/rides/"+leg+"/delivery-evidence",null,riderToken,Map.of()).getBody().path("data");
            long dropEvidence=0;for(var m:evidence.path("milestones"))if(m.path("milestone").asText().equals("DROPPED_OFF"))dropEvidence=m.path("id").asLong();
            assertTrue(dropEvidence>0,evidence.toString());
            assertEquals(403,call(HttpMethod.POST,"/portal/rider/rides/"+leg+"/delivery-evidence/confirm",Map.of("dropoffEvidenceId",dropEvidence,"delivered",true),driverToken,Map.of()).getStatusCode().value());
            var confirmation=call(HttpMethod.POST,"/portal/rider/rides/"+leg+"/delivery-evidence/confirm",Map.of("dropoffEvidenceId",dropEvidence,"delivered",true),riderToken,Map.of());
            assertEquals(200,confirmation.getStatusCode().value(),confirmation.toString());
            var completed=leg==id
                ? call(HttpMethod.POST,"/portal/driver/rides/"+leg+"/actions/complete",Map.of(),driverToken,Map.of("Idempotency-Key",UUID.randomUUID().toString()))
                : call(HttpMethod.POST,"/company/rides/"+leg+"/complete",Map.of(),token,Map.of());
            assertEquals(200,completed.getStatusCode().value(),completed.toString());
            if(leg==id) assertEquals("SCHEDULED",call(HttpMethod.GET,"/company/rides/"+backId,null,token,Map.of()).getBody().path("data").path("status").asText());
        }
        assertEquals("COMPLETED",call(HttpMethod.GET,"/company/rides/"+backId,null,token,Map.of()).getBody().path("data").path("status").asText());
    }
}
