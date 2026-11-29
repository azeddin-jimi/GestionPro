package com.gestionpro.member;
import jakarta.persistence.*;
import java.time.LocalDateTime;
@Entity @Table(name="project_members",uniqueConstraints=@UniqueConstraint(columnNames={"projectId","userId"}))
public class ProjectMember {
  @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
  @Column(nullable=false) private Long projectId;
  @Column(nullable=false) private Long userId;
  @Enumerated(EnumType.STRING) private RoleProjet roleProjet=RoleProjet.MEMBRE;
  private LocalDateTime dateAjout=LocalDateTime.now();
  public enum RoleProjet { RESPONSABLE,MEMBRE,OBSERVATEUR }
  public Long getId(){return id;} public void setId(Long v){id=v;}
  public Long getProjectId(){return projectId;} public void setProjectId(Long v){projectId=v;}
  public Long getUserId(){return userId;} public void setUserId(Long v){userId=v;}
  public RoleProjet getRoleProjet(){return roleProjet;} public void setRoleProjet(RoleProjet v){roleProjet=v;}
  public LocalDateTime getDateAjout(){return dateAjout;} public void setDateAjout(LocalDateTime v){dateAjout=v;}
}
