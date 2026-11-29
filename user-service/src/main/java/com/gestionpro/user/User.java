package com.gestionpro.user;
import jakarta.persistence.*;
import java.time.LocalDateTime;
@Entity @Table(name="users",indexes=@Index(name="uk_email",columnList="email",unique=true))
public class User {
  @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
  @Column(nullable=false) private String nom;
  @Column(nullable=false) private String prenom;
  @Column(nullable=false,unique=true) private String email;
  @Column(nullable=false) private String password;
  private String telephone;
  @Enumerated(EnumType.STRING) @Column(nullable=false) private Role role=Role.MEMBRE;
  private LocalDateTime dateCreation=LocalDateTime.now();
  private boolean actif=true;
  public enum Role { ADMIN,CHEF_PROJET,MEMBRE }
  public Long getId(){return id;} public void setId(Long id){this.id=id;}
  public String getNom(){return nom;} public void setNom(String v){nom=v;}
  public String getPrenom(){return prenom;} public void setPrenom(String v){prenom=v;}
  public String getEmail(){return email;} public void setEmail(String v){email=v;}
  public String getPassword(){return password;} public void setPassword(String v){password=v;}
  public String getTelephone(){return telephone;} public void setTelephone(String v){telephone=v;}
  public Role getRole(){return role;} public void setRole(Role v){role=v;}
  public LocalDateTime getDateCreation(){return dateCreation;} public void setDateCreation(LocalDateTime v){dateCreation=v;}
  public boolean isActif(){return actif;} public void setActif(boolean v){actif=v;}
}
