package com.raithanna.service;

import com.raithanna.dto.HelpComplaintRequest;
import com.raithanna.entity.HelpComplaint;
import com.raithanna.exception.BadRequestException;
import com.raithanna.repository.HelpComplaintRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HelpComplaintServiceTest {

    @Mock
    private HelpComplaintRepository helpComplaintRepository;

    @InjectMocks
    private HelpComplaintService helpComplaintService;

    @Test
    void createsSupportRequestWithTrimmedDetailsAndOpenStatus() {
        HelpComplaintRequest request = new HelpComplaintRequest();
        request.setName("  Ramesh Kumar  ");
        request.setPhone("9876543210");
        request.setTopic(" General Assistance ");
        request.setMessage("  Need help with my application.  ");
        when(helpComplaintRepository.save(any(HelpComplaint.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        HelpComplaint saved = helpComplaintService.createRequest(request);

        assertThat(saved.getName()).isEqualTo("Ramesh Kumar");
        assertThat(saved.getPhone()).isEqualTo("9876543210");
        assertThat(saved.getTopic()).isEqualTo("General Assistance");
        assertThat(saved.getMessage()).isEqualTo("Need help with my application.");
        assertThat(saved.getStatus()).isEqualTo("Open");
        verify(helpComplaintRepository).save(any(HelpComplaint.class));
    }

    @Test
    void rejectsUnsupportedRequestStatuses() {
        assertThatThrownBy(() -> helpComplaintService.updateStatus(1L, "Deleted"))
                .isInstanceOf(BadRequestException.class);

        verifyNoInteractions(helpComplaintRepository);
    }

    @Test
    void updatesRequestStatus() {
        HelpComplaint complaint = new HelpComplaint();
        when(helpComplaintRepository.findById(1L)).thenReturn(Optional.of(complaint));
        when(helpComplaintRepository.save(complaint)).thenReturn(complaint);

        HelpComplaint updated = helpComplaintService.updateStatus(1L, "In Review");

        assertThat(updated.getStatus()).isEqualTo("In Review");
        verify(helpComplaintRepository).save(complaint);
    }
}
