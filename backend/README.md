# Raithanna Agricultural Platform - Spring Boot Backend

Production-ready Spring Boot 3.3.5 backend built with Java 17, Spring Data JPA, Hibernate, Spring Security, JWT and OTP authentication, and PostgreSQL for the Raithanna Agri Platform.

---

## 1. Technology Stack

- **Language & Runtime:** Java 17 LTS
- **Framework:** Spring Boot 3.3.5
- **Web & REST:** Spring Web (MVC, RESTful APIs, CORS)
- **Data & ORM:** Spring Data JPA, Hibernate ORM 6.5
- **Security:** Spring Security 6 (Stateless, SessionCreationPolicy.STATELESS, Custom OncePerRequestFilter)
- **Authentication:** 
  - JWT Token Authentication (HMAC-SHA256, JJWT 0.12.6)
  - OTP Authentication (Phone-based verification)
- **Validation:** Spring Boot Starter Validation (Jakarta Validation)
- **Database:** PostgreSQL (Neon supported)
- **Build Tool:** Maven 3.9.9 (Maven Wrapper `mvnw` included)

## AWS S3 file uploads

Uploads are stored in the `raithanna` S3 bucket. Set `AWS_ACCESS_KEY` and
`AWS_SECRET_KEY` in the repository-root `.env.local` file (used by Docker
Compose) or as environment variables in the backend deployment. Do not commit
AWS credentials. The configured bucket must allow public reads for the returned
`https://raithanna.s3.us-east-1.amazonaws.com/{key}` URLs to be publicly
accessible.

