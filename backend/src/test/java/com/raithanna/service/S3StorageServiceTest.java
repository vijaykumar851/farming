package com.raithanna.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class S3StorageServiceTest {

    @Mock
    private S3Client s3Client;

    @Test
    void uploadsWithSanitizedUuidKeyAndReturnsPublicUrl() {
        S3StorageService storageService = new S3StorageService(s3Client, "raithanna", "us-east-1");
        MockMultipartFile file = new MockMultipartFile(
                "file", "farm image.png", "image/png", new byte[]{1, 2, 3});
        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class)))
                .thenReturn(PutObjectResponse.builder().build());

        String fileUrl = storageService.uploadFile(file);

        assertThat(fileUrl).matches("https://raithanna\\.s3\\.us-east-1\\.amazonaws\\.com/[0-9a-f-]{36}-farm_image\\.png");
        ArgumentCaptor<PutObjectRequest> requestCaptor = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3Client).putObject(requestCaptor.capture(), any(RequestBody.class));
        assertThat(requestCaptor.getValue().bucket()).isEqualTo("raithanna");
        assertThat(requestCaptor.getValue().contentType()).isEqualTo("image/png");
    }

    @Test
    void deletesTheObjectFromItsPublicUrl() {
        S3StorageService storageService = new S3StorageService(s3Client, "raithanna", "us-east-1");

        storageService.deleteFile("https://raithanna.s3.us-east-1.amazonaws.com/uuid-report.pdf");

        ArgumentCaptor<DeleteObjectRequest> requestCaptor = ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3Client).deleteObject(requestCaptor.capture());
        assertThat(requestCaptor.getValue().bucket()).isEqualTo("raithanna");
        assertThat(requestCaptor.getValue().key()).isEqualTo("uuid-report.pdf");
    }
}
