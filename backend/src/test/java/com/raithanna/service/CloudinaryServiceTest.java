package com.raithanna.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.raithanna.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CloudinaryServiceTest {

    private final CloudinaryService cloudinaryService = new CloudinaryService(
            new Cloudinary(ObjectUtils.asMap(
                    "cloud_name", "iaiyr52d",
                    "api_key", "test",
                    "api_secret", "test",
                    "secure", true
            )),
            "iaiyr52d"
    );

    @Test
    void extractsPublicIdFromOptimizedVersionedCloudinaryUrl() {
        assertThat(cloudinaryService.extractPublicId(
                "https://res.cloudinary.com/iaiyr52d/image/upload/f_auto,q_auto/v123456/raithanna/farms/photo.webp"
        )).isEqualTo("raithanna/farms/photo");
    }

    @Test
    void extractsPublicIdFromLegacyUnoptimizedCloudinaryUrl() {
        assertThat(cloudinaryService.extractPublicId(
                "https://res.cloudinary.com/iaiyr52d/image/upload/v123456/raithanna/photo.jpg"
        )).isEqualTo("raithanna/photo");
    }

    @Test
    void doesNotDeleteUrlsOutsideTheConfiguredCloudinaryFolder() {
        assertThat(cloudinaryService.extractPublicId(
                "https://res.cloudinary.com/other-cloud/image/upload/v123456/raithanna/photo.jpg"
        )).isNull();
        assertThat(cloudinaryService.extractPublicId(
                "https://images.example.com/raithanna/photo.jpg"
        )).isNull();
    }

    @Test
    void rejectsEmptyAndNonImageUploads() {
        assertThatThrownBy(() -> cloudinaryService.uploadImage(
                new MockMultipartFile("file", "empty.png", "image/png", new byte[0])
        )).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> cloudinaryService.uploadImage(
                new MockMultipartFile("file", "report.pdf", "application/pdf", new byte[]{1})
        )).isInstanceOf(BadRequestException.class);
    }

    @Test
    void rejectsInlineImageDataInDatabaseImageFields() {
        assertThatThrownBy(() -> CloudinaryService.rejectInlineImageData("data:image/png;base64,abc"))
                .isInstanceOf(BadRequestException.class);
        CloudinaryService.rejectInlineImageData("https://res.cloudinary.com/iaiyr52d/image/upload/photo.jpg");
    }
}
