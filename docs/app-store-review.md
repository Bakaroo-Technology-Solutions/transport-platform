# Bakaroo Transport — App Store Review Information

## 1. Application Purpose and Target Audience

Bakaroo Transport is a multi-tenant transportation management platform developed by Bakaroo Technology Solutions LLC.

The application is designed for transportation service providers, drivers, authorized riders, and guardians, including organizations providing transportation services to students, patients, and senior citizens.

The application helps manage scheduled transportation, assigned routes, real-time location tracking, trip status updates, and communication between authorized participants.

Bakaroo Transport is not an on-demand ride-hailing or public ride-booking application.

## 2. Application Access and Testing Instructions

The following demonstration accounts are provided for App Review. Sign in through the mobile app using the role-specific account:

**Driver**
- Username: `samuelweld2018+dt0110@gmail.com`
- Password: `password123`

**Rider**
- Username: `samuelweld2018+rt010@gmail.com`
- Password: `password123`

**Guardian**
- Username: `samuelweld2018+gt01@gmail.com`
- Password: `password123`

These accounts have preconfigured transportation assignments and sample data to demonstrate the application's core functionality. Driver, rider, and guardian accounts are mobile-only; they cannot sign in to the web application.

## 3. Screen Recording

A screen recording on a physical iPhone is **not available yet**. No recording URL has been provided for this submission document.

## 4. External Services and Technologies

The application uses:

- Bakaroo Transport backend REST APIs for business functionality and authentication, hosted at `https://transport.bakaroo.com/api`.
- Push notifications through Expo Notifications, using Apple Push Notification service (APNs) for iOS and Firebase Cloud Messaging (FCM) for Android delivery.
- Device location services for driver location updates during transportation tracking, subject to device permissions.
- Apple Maps on iOS and Google Maps on Android, displayed through `react-native-maps`.
- Amazon Web Services (AWS) for cloud hosting, including an AWS Lightsail/EC2 application host and an AWS RDS database.

## 5. Regional Availability

Bakaroo Transport is currently intended for transportation service providers operating within the United States. Core functionality is consistent across supported service regions.

## 6. Business Model and Regulatory Considerations

The application is free to download and is a companion mobile application to the Bakaroo Transport transportation management platform.

Transportation services are provided by independent transportation organizations using the platform. Bakaroo Technology Solutions LLC provides the software infrastructure and does not directly operate transportation services.

## 7. Account Management

Users do not create driver, rider, or guardian accounts in the mobile app. A participating transportation organization provisions these accounts through its administrator, who creates the user, assigns the appropriate role, and links the account to the relevant driver, rider, or guardian record. Organization owners are provisioned through the platform's application and administrator approval process.

Signed-in drivers, riders, and guardians can initiate account deletion from **Profile → Delete account** in the mobile app. After confirmation, the app removes the user's login credentials, personal account fields, portal access, saved push tokens, notifications, recovery jobs, and refresh sessions, then signs the user out.

Transportation profiles and trip, safety, billing, and audit records managed by the transportation provider may be retained when required for ongoing service, legal, safety, financial, or audit purposes. The account deletion action unlinks the user's app login from the provider-managed profile; it does not delete those provider-owned records. For questions about provider-managed records, users can contact their transportation organization's administrator or Bakaroo Support at [support@bakaroo.com](mailto:support@bakaroo.com).

## 8. Distribution Model

The application serves authorized users across participating independent transportation organizations, including drivers, riders, and guardians. Access is invitation/provisioning-based and scoped to the user's organization and assigned role.

## 9. Privacy Policy and Terms of Use

The mobile app and tenant web workspace require a signed-in user to review and separately accept the current Privacy Policy and Terms of Use before entering the workspace. A new document version requires renewed acceptance.

- Privacy Policy: https://transport.bakaroo.com/privacy-policy
- Terms of Use: https://transport.bakaroo.com/terms-of-use

The current documents are marked as drafts pending counsel review. They are not approved for production or App Store submission until counsel confirms the legal content, notices, rights, contact details, and jurisdiction-specific provisions and the published documents are updated accordingly.
