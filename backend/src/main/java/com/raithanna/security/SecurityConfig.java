package com.raithanna.security;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Autowired
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:3000,https://onrender.com}")
    private String[] allowedOrigins;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .cors(Customizer.withDefaults())
            .csrf(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.getWriter().write("{\"status\":401,\"success\":false,\"message\":\"Authentication required. Please log in.\"}");
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.getWriter().write("{\"status\":403,\"success\":false,\"message\":\"Access denied for your account role.\"}");
                })
            )
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/admin/auth/login", "/api/admin/auth/logout").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/help-complaints").permitAll()
                .requestMatchers("/api/help-complaints", "/api/help-complaints/**").hasRole("ADMIN")
                .requestMatchers("/api/auth/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/bridge/snapshot", "/api/bridge/script.js").permitAll()
                .requestMatchers("/api/bridge/sync").authenticated()
                .requestMatchers("/uploads/**").permitAll()

                // Public catalog and market price reads
                .requestMatchers(HttpMethod.GET, "/api/daily-updates").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/daily-updates").hasAnyRole("AGENT", "AGRICULTURAL_EXPERT", "ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/daily-updates/**").hasAnyRole("AGENT", "AGRICULTURAL_EXPERT", "ADMIN")

                .requestMatchers(HttpMethod.GET, "/api/business-listings/my-listings")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "VENDOR", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/business-listings", "/api/business-listings/*").permitAll()
                .requestMatchers("/api/business-listings/**")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "VENDOR", "ADMIN")

                .requestMatchers(HttpMethod.GET, "/api/vendor-services/my-services")
                    .hasAnyRole("VENDOR", "AGRICULTURAL_EXPERT", "SOIL_TESTER", "BUYER", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/vendor-services/machinery-requests")
                    .hasAnyRole("VENDOR", "FARMER", "AGENT", "ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/vendor-services/machinery-requests")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "AGENT", "ADMIN")
                .requestMatchers(HttpMethod.PATCH, "/api/vendor-services/machinery-requests/*/status")
                    .hasAnyRole("VENDOR", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/vendor-services", "/api/vendor-services/*").permitAll()
                .requestMatchers("/api/vendor-services/**")
                    .hasAnyRole("VENDOR", "AGRICULTURAL_EXPERT", "SOIL_TESTER", "BUYER", "ADMIN")

                .requestMatchers(HttpMethod.GET, "/api/land-listings/owner/**").hasAnyRole("LANDOWNER", "FARMER", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/land-listings", "/api/land-listings/available", "/api/land-listings/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/land-listings/*/applications").hasAnyRole("TENANT_FARMER", "FARMER", "ADMIN")
                .requestMatchers("/api/land-listings/**").hasAnyRole("LANDOWNER", "FARMER", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/lease-applications/tenant/**").hasAnyRole("TENANT_FARMER", "FARMER", "ADMIN")
                .requestMatchers("/api/lease-applications/**").hasAnyRole("LANDOWNER", "FARMER", "TENANT_FARMER", "ADMIN")

                // Agent & Farmer crop-need operations
                .requestMatchers(HttpMethod.POST, "/api/agent/applications").permitAll()
                .requestMatchers("/api/agent/farmer-crop-needs/**")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "AGENT", "ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/agent/requests")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "AGENT", "ADMIN")
                .requestMatchers("/api/agent/**").hasAnyRole("AGENT", "ADMIN")

                // Crop Disease & Agricultural Expert APIs
                .requestMatchers(HttpMethod.POST, "/api/crop-diseases/requests")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/crop-diseases/requests/**")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/crop-diseases/requests/farmer/**", "/api/crop-diseases/reports/farmer/**", "/api/crop-diseases/reports/request/**")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "AGRICULTURAL_EXPERT", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/crop-diseases/reports")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "AGRICULTURAL_EXPERT", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/crop-diseases/requests")
                    .hasAnyRole("AGRICULTURAL_EXPERT", "ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/crop-diseases/reports")
                    .hasAnyRole("AGRICULTURAL_EXPERT", "ADMIN")

                // Soil Testing APIs
                .requestMatchers(HttpMethod.POST, "/api/soil-tests/requests")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "AGENT", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/soil-tests/requests/farmer/**")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "SOIL_TESTER", "AGENT", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/soil-tests/requests").hasAnyRole("SOIL_TESTER", "AGENT", "ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/soil-tests/requests/*/accept", "/api/soil-tests/requests/*/reject").hasAnyRole("SOIL_TESTER", "ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/soil-tests/reports")
                    .hasAnyRole("FARMER", "TENANT_FARMER", "LANDOWNER", "SOIL_TESTER", "AGENT", "ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/soil-tests/reports").hasAnyRole("SOIL_TESTER", "ADMIN")
                .requestMatchers(HttpMethod.PATCH, "/api/soil-tests/reports/*/document").hasAnyRole("SOIL_TESTER", "ADMIN")

                // Buyer Orders & Shared Authenticated APIs
                .requestMatchers(HttpMethod.POST, "/api/buyer-orders")
                    .hasAnyRole("BUYER", "VENDOR", "FARMER", "TENANT_FARMER", "LANDOWNER", "ADMIN")
                .requestMatchers("/api/buyer-orders/**")
                    .hasAnyRole("FARMER", "BUYER", "VENDOR", "ADMIN")

                .requestMatchers(HttpMethod.POST, "/api/farm-visits").permitAll()
                .requestMatchers("/api/farm-visits/**").authenticated()
                .requestMatchers("/api/users/**").authenticated()
                .requestMatchers("/api/notifications/**", "/api/messages/**", "/api/upload").authenticated()
                .anyRequest().authenticated()
            );

        http.addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(Arrays.asList(allowedOrigins));
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(Arrays.asList("Authorization", "Content-Type", "X-Requested-With", "Accept", "Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers"));
        configuration.setExposedHeaders(Arrays.asList("Access-Control-Allow-Origin", "Access-Control-Allow-Credentials", "Authorization"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
