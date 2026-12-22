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
- **Image storage:** Cloudinary (optimized secure image URLs persisted in PostgreSQL)
- **Build Tool:** Maven 3.9.9 (Maven Wrapper `mvnw` included)

## Cloudinary Configuration

Set `CLOUDINARY_API_SECRET` in the backend environment. The cloud name and API key default to the Raithanna Cloudinary account and can be overridden with `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_API_KEY`. Image uploads use the existing `POST /api/upload` endpoint; image files are stored in Cloudinary, while non-image documents continue to use local upload storage. Create and update routes for users, business listings, vendor services, and land listings also accept multipart requests with their JSON part (`updates`, `listing`, or `service`) and an optional image part (`profileImage` or `image`). Crop disease request creation accepts `request` and an optional `photo` part.

## Help & Complaints

The public `POST /api/help-complaints` endpoint accepts a name, 10-digit mobile number, topic, and message. Admins can review requests with `GET /api/help-complaints` and update their status with `PATCH /api/help-complaints/{id}/status` using `Open`, `In Review`, or `Resolved`. Before deploying with `JPA_DDL_AUTO=validate`, apply `docs/database/migrations/2026-12-22_create_help_complaints.sql` to the PostgreSQL database.

