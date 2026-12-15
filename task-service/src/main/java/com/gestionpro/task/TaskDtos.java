package com.gestionpro.task;
import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
public class TaskDtos {
  public record Request(@NotBlank String titre,@Size(max=2000) String description,@NotNull @JsonAlias("priority") String priorite,@NotNull @JsonAlias("status") String statut,LocalDate dateDebut,LocalDate dateEcheance,@Min(0)@Max(100) Integer pourcentageAvancement,@NotNull Long projectId,Long assignedUserId){}
  public record Response(Long id,String titre,String description,String priorite,String statut,LocalDate dateDebut,LocalDate dateEcheance,Integer pourcentageAvancement,Long projectId,Long assignedUserId,String priority,String status,java.time.LocalDateTime createdAt,java.time.LocalDateTime updatedAt){}
  public record Statistics(long totalTasks,long completedTasks,double progress){}
}
