package com.gestionpro.user;
import jakarta.validation.constraints.*;
public class Dtos {
  public record RegisterRequest(@NotBlank String nom,@NotBlank String prenom,@Email @NotBlank String email,@NotBlank @Size(min=6) String password,String telephone) {}
  public record CreateUserRequest(@NotBlank String nom,@NotBlank String prenom,@Email @NotBlank String email,
                                 @NotBlank @Size(min=8) String password,
                                 @Pattern(regexp="ADMIN|CHEF_PROJET|MEMBRE") String role,String telephone) {}
  public record LoginRequest(@Email @NotBlank String email,@NotBlank String password) {}
  public record AuthResponse(String token,UserResponse user) {}
  public record UserResponse(Long id,String nom,String prenom,String email,String telephone,String role,boolean actif,java.time.LocalDateTime dateCreation) {
    public static UserResponse from(User u){return new UserResponse(u.getId(),u.getNom(),u.getPrenom(),u.getEmail(),u.getTelephone(),u.getRole().name(),u.isActif(),u.getDateCreation());}
  }
  public record UserOption(Long id,String nom,String prenom,boolean actif) {
    public static UserOption from(User u){return new UserOption(u.getId(),u.getNom(),u.getPrenom(),u.isActif());}
  }
  public record UpdateUserRequest(@NotBlank String nom,@NotBlank String prenom,String telephone,String role,Boolean actif,@Size(min=8) String password) {}
}
