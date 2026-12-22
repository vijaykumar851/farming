package com.raithanna.service;

import com.raithanna.entity.CropDiseaseReport;
import com.raithanna.entity.CropDiseaseRequest;
import com.raithanna.exception.ForbiddenException;
import com.raithanna.repository.CropDiseaseReportRepository;
import com.raithanna.repository.CropDiseaseRequestRepository;
import com.raithanna.security.AuthenticatedUser;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CropDiseaseServiceTest {

    @Mock
    private CropDiseaseRequestRepository requestRepository;

    @Mock
    private CropDiseaseReportRepository reportRepository;

    @InjectMocks
    private CropDiseaseService cropDiseaseService;

    @Test
    void deletesOwnedRequestAndItsExpertReports() {
        CropDiseaseRequest request = new CropDiseaseRequest();
        request.setId("request-1");
        request.setFarmerPhone("+91 9876543210");
        CropDiseaseReport report = new CropDiseaseReport();
        report.setRequestId("request-1");
        AuthenticatedUser farmer = new AuthenticatedUser(12L, "9876543210", "FARMER", null, List.of(), false);

        when(requestRepository.findById("request-1")).thenReturn(Optional.of(request));
        when(reportRepository.findByRequestId("request-1")).thenReturn(List.of(report));

        cropDiseaseService.deleteRequest("request-1", farmer);

        verify(reportRepository).deleteAll(List.of(report));
        verify(requestRepository).delete(request);
    }

    @Test
    void rejectsDeletingAnotherFarmersRequest() {
        CropDiseaseRequest request = new CropDiseaseRequest();
        request.setId("request-1");
        request.setFarmerId("12");
        AuthenticatedUser farmer = new AuthenticatedUser(13L, "5551234567", "FARMER", null, List.of(), false);
        when(requestRepository.findById("request-1")).thenReturn(Optional.of(request));

        assertThatThrownBy(() -> cropDiseaseService.deleteRequest("request-1", farmer))
                .isInstanceOf(ForbiddenException.class);

        verifyNoInteractions(reportRepository);
    }
}
