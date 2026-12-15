package com.gestionpro.member;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
public class MemberDtos {
  public record Request(@NotNull Long userId,@NotNull String roleProjet){}
  public record UpdateRequest(@NotNull String roleProjet){}
  public record Response(Long id,Long projectId,Long userId,String roleProjet,LocalDateTime dateAjout){}
  public record Workload(Long userId,long projectCount,long totalTasks,long completedTasks){}
  public record Statistics(long assignmentCount){}
}
