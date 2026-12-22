package com.raithanna.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class HelpComplaintRequest {

    @NotBlank(message = "Your name is required.")
    @Size(max = 120, message = "Your name must be 120 characters or fewer.")
    private String name;

    @NotBlank(message = "A valid mobile number is required.")
    @Pattern(regexp = "^[6-9]\\d{9}$", message = "Please enter a valid 10-digit mobile number.")
    private String phone;

    @NotBlank(message = "Please select a topic.")
    @Size(max = 100, message = "The topic must be 100 characters or fewer.")
    private String topic;

    @NotBlank(message = "Your message is required.")
    @Size(max = 2000, message = "Your message must be 2000 characters or fewer.")
    private String message;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
}
