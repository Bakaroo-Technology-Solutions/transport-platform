package com.transportplatform.tms.common.idempotency;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.MapperFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.stereotype.Component;

/** Reproduces the Jackson 2 encodings used for persisted request hashes. */
@Component
public final class LegacyIdempotencyFingerprint {
    private final ObjectMapper isoDateMapper = createMapper().disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
    // Invoice generation historically used a standalone mapper with timestamp dates enabled.
    private final ObjectMapper invoiceMapper = createMapper();

    public String hash(Object request) {
        return hashJson(isoDateMapper, request);
    }

    public String hashInvoiceRequest(Object request) {
        return hashJson(invoiceMapper, request);
    }

    private ObjectMapper createMapper() {
        return new ObjectMapper()
                .registerModule(new JavaTimeModule())
                .disable(MapperFeature.SORT_PROPERTIES_ALPHABETICALLY);
    }

    private String hashJson(ObjectMapper mapper, Object request) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(mapper.writeValueAsBytes(request)));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Idempotency request encoding failed.", exception);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable.", exception);
        }
    }
}
