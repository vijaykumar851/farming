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

## Run Frontend and Backend with Docker Compose

For the VPS deployment, point the `raithanna.com` DNS A/AAAA record at the server, allow inbound ports 80 and 443, and put these values in the repository-root `.env.local`:

- `DATABASE_URL` — the rotated Neon connection string
- `JWT_SECRET` — a unique random value of at least 32 characters
- `ADMIN_PASSWORD` — a strong, unique admin password of at least 16 characters

Keep `.env.local` out of source control. Then run from the repository root:

```sh
docker compose up --build
```

Open <https://raithanna.com>. Caddy obtains and renews the HTTPS certificate and forwards traffic to Nginx, which routes `/api` and `/uploads` requests to the backend container. The backend is not published directly. Uploaded files and TLS certificates are stored in Docker volumes.

The backend requires `DATABASE_URL`, `JWT_SECRET`, and `ADMIN_PASSWORD` and will fail to start if configuration is missing or the JWT/admin secrets are too short. Compose restricts CORS to `https://raithanna.com` and enables HTTPS-only admin cookies. Hibernate validates the schema; provision/migrate the Neon schema before deploying. Back up the `backend_uploads` volume and Neon data separately.

The frontend uses `VITE_API_BASE_URL=/api` in its single local `.env` file. Vite proxies that path to `localhost:8080` during development; the production Nginx container proxies it to the backend service. Do not commit `.env` files or put credentials in frontend variables.
