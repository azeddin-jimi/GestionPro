package com.gestionpro.project;
import jakarta.persistence.*;
import java.time.*;
@Entity @Table(name="projects")
public class Project {
  @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
  @Column(nullable=false) private String nom;
  @Column(length=2000) private String description;
  private LocalDate dateDebut; private LocalDate dateFin;
  @Enumerated(EnumType.STRING) @Column(nullable=false) private Status statut=Status.PLANIFIE;
  private Long ownerId; private LocalDateTime dateCreation=LocalDateTime.now();
  public enum Status { PLANIFIE,EN_COURS,EN_PAUSE,TERMINE,ANNULE }
  public Long getId(){return id;} public void setId(Long v){id=v;}
  public String getNom(){return nom;} public void setNom(String v){nom=v;}
  public String getDescription(){return description;} public void setDescription(String v){description=v;}
  public LocalDate getDateDebut(){return dateDebut;} public void setDateDebut(LocalDate v){dateDebut=v;}
  public LocalDate getDateFin(){return dateFin;} public void setDateFin(LocalDate v){dateFin=v;}
  public Status getStatut(){return statut;} public void setStatut(Status v){statut=v;}
  public Long getOwnerId(){return ownerId;} public void setOwnerId(Long v){ownerId=v;}
  public LocalDateTime getDateCreation(){return dateCreation;} public void setDateCreation(LocalDateTime v){dateCreation=v;}
}
