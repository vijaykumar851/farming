-- ==========================================================
-- Raithanna Agricultural Platform - Production Database Schema
-- Database: raithanna_db
-- Dialect: MySQL 8.0+
-- ==========================================================

CREATE DATABASE IF NOT EXISTS `raithanna_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `raithanna_db`;

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Users Table
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `mobile` VARCHAR(20) NOT NULL UNIQUE,
    `full_name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(120),
    `role` VARCHAR(50) NOT NULL, -- Farmer, Vendor, Agent, Tenant Farmer, Landowner, Buyer, Admin
    `vendor_type` VARCHAR(100),
    `vendor_types` TEXT,
    `business_name` VARCHAR(150),
    `state` VARCHAR(100),
    `district` VARCHAR(100),
    `mandal` VARCHAR(100),
    `village` VARCHAR(100),
    `address` VARCHAR(255),
    `profile_image` LONGTEXT,
    `password` VARCHAR(255),
    `vendor_approval_status` VARCHAR(30) DEFAULT 'Pending', -- Pending, Active, Rejected, Blocked
    `status` VARCHAR(30) DEFAULT 'Active', -- Active, Suspended, Banned
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_users_mobile` (`mobile`),
    INDEX `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Land Listings Table
DROP TABLE IF EXISTS `land_listings`;
CREATE TABLE `land_listings` (
    `id` VARCHAR(100) PRIMARY KEY,
    `owner_id` VARCHAR(100) NOT NULL,
    `owner_name` VARCHAR(100) NOT NULL,
    `owner_phone` VARCHAR(20) NOT NULL,
    `land_name` VARCHAR(150) NOT NULL,
    `area` DOUBLE NOT NULL,
    `unit` VARCHAR(30) DEFAULT 'Acres',
    `state` VARCHAR(100),
    `district` VARCHAR(100),
    `mandal` VARCHAR(100),
    `village` VARCHAR(100),
    `location` VARCHAR(255),
    `soil_type` VARCHAR(100),
    `water_source` VARCHAR(100),
    `expected_rent` DECIMAL(12,2),
    `lease_duration` VARCHAR(50),
    `payment_frequency` VARCHAR(100),
    `available` BOOLEAN DEFAULT TRUE,
    `image_url` LONGTEXT,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_land_owner` (`owner_id`),
    INDEX `idx_land_available` (`available`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Lease Applications Table
DROP TABLE IF EXISTS `lease_applications`;
CREATE TABLE `lease_applications` (
    `id` VARCHAR(100) PRIMARY KEY,
    `listing_id` VARCHAR(100) NOT NULL,
    `tenant_name` VARCHAR(100) NOT NULL,
    `tenant_phone` VARCHAR(20) NOT NULL,
    `offered_rent` DECIMAL(12,2) NOT NULL,
    `proposed_duration` VARCHAR(50),
    `experience` VARCHAR(255),
    `status` VARCHAR(50) DEFAULT 'Application Submitted', -- Application Submitted, Under Negotiation, Agreement Finalized, Rejected
    `date` VARCHAR(50),
    `agreement_no` VARCHAR(100),
    `agreement_date` VARCHAR(50),
    `sample_agreement_json` LONGTEXT,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_lease_land` FOREIGN KEY (`listing_id`) REFERENCES `land_listings` (`id`) ON DELETE CASCADE,
    INDEX `idx_lease_tenant` (`tenant_phone`),
    INDEX `idx_lease_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Business Listings Table
DROP TABLE IF EXISTS `business_listings`;
CREATE TABLE `business_listings` (
    `id` VARCHAR(100) PRIMARY KEY,
    `type` VARCHAR(50) NOT NULL, -- crops, inventory, valueAddition, storageFacilities, projects
    `title` VARCHAR(200) NOT NULL,
    `category` VARCHAR(100),
    `variety` VARCHAR(100),
    `quantity` DOUBLE,
    `unit` VARCHAR(50),
    `price` DECIMAL(12,2),
    `price_per_unit` DECIMAL(12,2),
    `location` VARCHAR(255),
    `farmer_name` VARCHAR(100),
    `farmer_phone` VARCHAR(20),
    `status` VARCHAR(50) DEFAULT 'Active',
    `image_url` LONGTEXT,
    `description` TEXT,
    `harvest_date` VARCHAR(50),
    `additional_details_json` LONGTEXT,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_business_type` (`type`),
    INDEX `idx_business_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Soil Test Requests Table
DROP TABLE IF EXISTS `soil_test_requests`;
CREATE TABLE `soil_test_requests` (
    `id` VARCHAR(100) PRIMARY KEY,
    `farmer_name` VARCHAR(100) NOT NULL,
    `farmer_phone` VARCHAR(20),
    `location` VARCHAR(255),
    `crop` VARCHAR(100),
    `requested_on` VARCHAR(50),
    `status` VARCHAR(50) DEFAULT 'pending', -- pending, accepted, completed
    `tester_id` VARCHAR(100),
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_soil_req_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Soil Test Reports Table
DROP TABLE IF EXISTS `soil_test_reports`;
CREATE TABLE `soil_test_reports` (
    `id` VARCHAR(100) PRIMARY KEY,
    `farmer_name` VARCHAR(100) NOT NULL,
    `location` VARCHAR(255),
    `crop` VARCHAR(100),
    `test_date` VARCHAR(50),
    `soil_ph` VARCHAR(20),
    `nitrogen` VARCHAR(50),
    `phosphorus` VARCHAR(50),
    `potassium` VARCHAR(50),
    `organic_carbon` VARCHAR(50),
    `micronutrients` VARCHAR(255),
    `recommendation` TEXT,
    `status` VARCHAR(50) DEFAULT 'Completed',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Crop Disease Requests Table
DROP TABLE IF EXISTS `crop_disease_requests`;
CREATE TABLE `crop_disease_requests` (
    `id` VARCHAR(100) PRIMARY KEY,
    `farmer_key` VARCHAR(100),
    `farmer_name` VARCHAR(100) NOT NULL,
    `farmer_phone` VARCHAR(20),
    `crop_name` VARCHAR(100) NOT NULL,
    `crop_category` VARCHAR(100),
    `location` VARCHAR(255),
    `symptoms` TEXT,
    `affected_area` VARCHAR(100),
    `photo_url` LONGTEXT,
    `status` VARCHAR(50) DEFAULT 'Pending', -- Pending, Diagnosed, Resolved
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_disease_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Crop Disease Reports Table
DROP TABLE IF EXISTS `crop_disease_reports`;
CREATE TABLE `crop_disease_reports` (
    `id` VARCHAR(100) PRIMARY KEY,
    `request_id` VARCHAR(100) NOT NULL,
    `expert_name` VARCHAR(100) NOT NULL,
    `expert_phone` VARCHAR(20),
    `diagnosis` TEXT NOT NULL,
    `recommended_pesticide` VARCHAR(255),
    `dosage` VARCHAR(255),
    `preventive_measures` TEXT,
    `status` VARCHAR(50) DEFAULT 'Diagnosed',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_report_request` (`request_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Daily Updates Table
DROP TABLE IF EXISTS `daily_updates`;
CREATE TABLE `daily_updates` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `expert_name` VARCHAR(100) NOT NULL,
    `date` VARCHAR(50),
    `weather_alert` TEXT,
    `crop_advisory` TEXT,
    `general_advisory` TEXT,
    `market_prices_json` LONGTEXT,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Vendor Services Table
DROP TABLE IF EXISTS `vendor_services`;
CREATE TABLE `vendor_services` (
    `id` VARCHAR(100) PRIMARY KEY,
    `vendor_id` VARCHAR(100),
    `vendor_name` VARCHAR(100),
    `vendor_phone` VARCHAR(20),
    `service_type` VARCHAR(100) NOT NULL, -- MACHINERY, FENCING, IRRIGATION, LABOUR, FINANCE, STORAGE, TRAINING, SEEDS
    `title` VARCHAR(200) NOT NULL,
    `category` VARCHAR(100),
    `rate` DECIMAL(12,2),
    `unit` VARCHAR(50),
    `service_area` VARCHAR(255),
    `location` VARCHAR(255),
    `contact_number` VARCHAR(50),
    `description` TEXT,
    `image_url` LONGTEXT,
    `status` VARCHAR(50) DEFAULT 'Active',
    `extra_data_json` LONGTEXT,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_vendor_service_type` (`service_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Machinery Requests Table
DROP TABLE IF EXISTS `machinery_requests`;
CREATE TABLE `machinery_requests` (
    `id` VARCHAR(100) PRIMARY KEY,
    `farmer_name` VARCHAR(100) NOT NULL,
    `farmer_phone` VARCHAR(20),
    `machinery_type` VARCHAR(100) NOT NULL,
    `acres` VARCHAR(50),
    `date` VARCHAR(50),
    `location` VARCHAR(255),
    `status` VARCHAR(50) DEFAULT 'Pending',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Agent Requests Table
DROP TABLE IF EXISTS `agent_requests`;
CREATE TABLE `agent_requests` (
    `id` VARCHAR(100) PRIMARY KEY,
    `farmer_id` VARCHAR(100),
    `farmer_name` VARCHAR(100) NOT NULL,
    `farmer_phone` VARCHAR(20),
    `crop` VARCHAR(100),
    `land_area` VARCHAR(50),
    `location` VARCHAR(255),
    `service_needed` VARCHAR(255),
    `assigned_agent` VARCHAR(100),
    `assigned_vendor` VARCHAR(100),
    `status` VARCHAR(50) DEFAULT 'New', -- New, In Progress, Assigned, Completed
    `progress_json` LONGTEXT,
    `machine_items_json` LONGTEXT,
    `supply_items_json` LONGTEXT,
    `farmer_crop_need_id` VARCHAR(100),
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_agent_req_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Farmer Crop Needs Table
DROP TABLE IF EXISTS `farmer_crop_needs`;
CREATE TABLE `farmer_crop_needs` (
    `id` VARCHAR(100) PRIMARY KEY,
    `farmer_id` VARCHAR(100),
    `farmer_name` VARCHAR(100) NOT NULL,
    `crop` VARCHAR(100) NOT NULL,
    `needs_json` LONGTEXT,
    `status` VARCHAR(50) DEFAULT 'Pending',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Agent Applications Table
DROP TABLE IF EXISTS `agent_applications`;
CREATE TABLE `agent_applications` (
    `id` VARCHAR(100) PRIMARY KEY,
    `applicant_name` VARCHAR(100) NOT NULL,
    `mobile` VARCHAR(20) NOT NULL,
    `email` VARCHAR(100),
    `experience` VARCHAR(255),
    `district` VARCHAR(100),
    `mandal` VARCHAR(100),
    `village` VARCHAR(100),
    `status` VARCHAR(50) DEFAULT 'Pending',
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Buyer Orders Table
DROP TABLE IF EXISTS `buyer_orders`;
CREATE TABLE `buyer_orders` (
    `id` VARCHAR(100) PRIMARY KEY,
    `buyer_name` VARCHAR(100) NOT NULL,
    `buyer_phone` VARCHAR(20) NOT NULL,
    `listing_id` VARCHAR(100),
    `crop_name` VARCHAR(100) NOT NULL,
    `quantity` DOUBLE NOT NULL,
    `unit` VARCHAR(30) DEFAULT 'Quintals',
    `total_price` DECIMAL(12,2) NOT NULL,
    `order_date` VARCHAR(50),
    `status` VARCHAR(50) DEFAULT 'Pending',
    `delivery_address` VARCHAR(255),
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Admin Settings Table
DROP TABLE IF EXISTS `admin_settings`;
CREATE TABLE `admin_settings` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `setting_key` VARCHAR(100) NOT NULL UNIQUE,
    `setting_value` LONGTEXT NOT NULL,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Help & Complaints Table
CREATE TABLE IF NOT EXISTS `help_complaints` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(10) NOT NULL,
    `topic` VARCHAR(100) NOT NULL,
    `message` TEXT NOT NULL,
    `submitted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Open',
    INDEX `idx_help_complaints_submitted_at` (`submitted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Notifications Table
DROP TABLE IF EXISTS `notifications`;
CREATE TABLE `notifications` (
    `id` VARCHAR(100) PRIMARY KEY,
    `user_id` VARCHAR(100),
    `user_role` VARCHAR(50),
    `title` VARCHAR(200) NOT NULL,
    `message` TEXT,
    `type` VARCHAR(50) DEFAULT 'info',
    `is_read` BOOLEAN DEFAULT FALSE,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Chat Messages Table
DROP TABLE IF EXISTS `chat_messages`;
CREATE TABLE `chat_messages` (
    `id` VARCHAR(100) PRIMARY KEY,
    `sender_id` VARCHAR(100) NOT NULL,
    `sender_name` VARCHAR(100) NOT NULL,
    `receiver_id` VARCHAR(100) NOT NULL,
    `receiver_name` VARCHAR(100),
    `content` TEXT NOT NULL,
    `sent_at` VARCHAR(50),
    `is_read` BOOLEAN DEFAULT FALSE,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
