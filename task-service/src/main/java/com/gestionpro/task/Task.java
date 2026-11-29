package com.gestionpro.task;
import jakarta.persistence.*;
import java.time.*;
@Entity @Table(name="tasks")
public class Task {
  @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
  @Column(nullable=false) private String titre;
  @Column(length=2000) private String description;
  @Enumerated(EnumType.STRING) private Priorite priorite=Priorite.MOYENNE;
  @Enumerated(EnumType.STRING) private Statut statut=Statut.A_FAIRE;
  private LocalDate dateDebut; private LocalDate dateEcheance;
  private Integer pourcentageAvancement=0;
  @Column(nullable=false) private Long projectId;
  private Long assignedUserId;
  private LocalDateTime createdAt=LocalDateTime.now(); private LocalDateTime updatedAt=LocalDateTime.now();
  public enum Priorite { BASSE,MOYENNE,HAUTE,CRITIQUE }
  public enum Statut { A_FAIRE,EN_COURS,EN_REVISION,TERMINEE,BLOQUEE }
  public Long getId(){return id;} public void setId(Long v){id=v;}
  public String getTitre(){return titre;} public void setTitre(String v){titre=v;}
  public String getDescription(){return description;} public void setDescription(String v){description=v;}
  public Priorite getPriorite(){return priorite;} public void setPriorite(Priorite v){priorite=v;}
  public Statut getStatut(){return statut;} public void setStatut(Statut v){statut=v;}
  public LocalDate getDateDebut(){return dateDebut;} public void setDateDebut(LocalDate v){dateDebut=v;}
  public LocalDate getDateEcheance(){return dateEcheance;} public void setDateEcheance(LocalDate v){dateEcheance=v;}
  public Integer getPourcentageAvancement(){return pourcentageAvancement;} public void setPourcentageAvancement(Integer v){pourcentageAvancement=v;}
  public Long getProjectId(){return projectId;} public void setProjectId(Long v){projectId=v;}
  public Long getAssignedUserId(){return assignedUserId;} public void setAssignedUserId(Long v){assignedUserId=v;}
  public LocalDateTime getCreatedAt(){return createdAt;} public void setCreatedAt(LocalDateTime v){createdAt=v;}
  public LocalDateTime getUpdatedAt(){return updatedAt;} public void setUpdatedAt(LocalDateTime v){updatedAt=v;}
}
