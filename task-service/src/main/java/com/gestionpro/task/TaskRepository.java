package com.gestionpro.task;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface TaskRepository extends JpaRepository<Task,Long>{
  List<Task> findByProjectId(Long projectId);
  List<Task> findByAssignedUserId(Long userId);
  List<Task> findByStatut(Task.Statut statut);
}
