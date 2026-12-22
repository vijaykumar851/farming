package com.raithanna.repository;

import com.raithanna.entity.HelpComplaint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface HelpComplaintRepository extends JpaRepository<HelpComplaint, Long> {
    List<HelpComplaint> findAllByOrderBySubmittedAtDesc();
}
