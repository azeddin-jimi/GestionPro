package com.gestionpro.project;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
public class ProjectDtos {
  public record Request(@NotBlank String nom,@Size(max=2000) String description,@NotNull LocalDate dateDebut,@NotNull LocalDate dateFin,@NotNull String statut,@NotNull Long ownerId){}
  public record Response(Long id,String nom,String description,LocalDate dateDebut,LocalDate dateFin,String statut,Long ownerId,double progress,java.time.LocalDateTime dateCreation){}
  public record Statistics(long totalTasks,long completedTasks,double progress){}
}
