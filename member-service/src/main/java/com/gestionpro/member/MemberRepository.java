package com.gestionpro.member;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface MemberRepository extends JpaRepository<ProjectMember,Long>{
  List<ProjectMember> findByProjectId(Long projectId);
  List<ProjectMember> findByUserId(Long userId);
  Optional<ProjectMember> findByProjectIdAndUserId(Long projectId,Long userId);
  boolean existsByProjectIdAndUserId(Long projectId,Long userId);
}
