package com.gestionpro.user;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api")
public class AuthController {
  private final UserRepository repo;
  private final JwtService jwt;
  private final PasswordEncoder encoder;
  private final NotificationService notifications;

  public AuthController(UserRepository repo, JwtService jwt, PasswordEncoder encoder,
                        NotificationService notifications) {
    this.repo = repo;
    this.jwt = jwt;
    this.encoder = encoder;
    this.notifications = notifications;
  }

  @PostMapping("/auth/register")
  public ResponseEntity<Dtos.AuthResponse> register(@Valid @RequestBody Dtos.RegisterRequest request) {
    String email = normalizeEmail(request.email());
    if (repo.existsByEmail(email)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette adresse e-mail est déjà utilisée.");
    }

    User user = new User();
    user.setNom(request.nom().trim());
    user.setPrenom(request.prenom().trim());
    user.setEmail(email);
    user.setTelephone(request.telephone());
    user.setPassword(encoder.encode(request.password()));
    user = repo.save(user);
    notifications.create(new NotificationDtos.CreateRequest(user.getId(), Notification.Type.USER_ADDED,
      "Bienvenue sur GestionPro", "Votre compte GestionPro est prêt à être utilisé.",
      null, null, "/settings", null));
    return ResponseEntity.status(HttpStatus.CREATED)
      .body(new Dtos.AuthResponse(jwt.generate(user), Dtos.UserResponse.from(user)));
  }

  @PostMapping("/auth/login")
  public Dtos.AuthResponse login(@Valid @RequestBody Dtos.LoginRequest request) {
    User user = repo.findByEmail(normalizeEmail(request.email()))
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiants invalides."));
    if (!user.isActif() || !encoder.matches(request.password(), user.getPassword())) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiants invalides.");
    }
    return new Dtos.AuthResponse(jwt.generate(user), Dtos.UserResponse.from(user));
  }

  @GetMapping("/users")
  public List<Dtos.UserResponse> all(Authentication authentication) {
    requireAdmin(authentication);
    return repo.findAll().stream().map(Dtos.UserResponse::from).toList();
  }

  @PostMapping("/users")
  public ResponseEntity<Dtos.UserResponse> create(@Valid @RequestBody Dtos.CreateUserRequest request,
                                                   Authentication authentication) {
    requireAdmin(authentication);
    String email = normalizeEmail(request.email());
    if (repo.existsByEmail(email)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette adresse e-mail est déjà utilisée.");
    }

    User user = new User();
    user.setNom(request.nom().trim());
    user.setPrenom(request.prenom().trim());
    user.setEmail(email);
    user.setTelephone(request.telephone());
    user.setPassword(encoder.encode(request.password()));
    if (request.role() != null) {
      user.setRole(User.Role.valueOf(request.role()));
    }
    User saved = repo.save(user);
    notifications.create(new NotificationDtos.CreateRequest(saved.getId(), Notification.Type.USER_ADDED,
      "Compte créé", "Votre compte GestionPro a été créé par un administrateur.",
      null, null, "/settings", null));
    return ResponseEntity.status(HttpStatus.CREATED).body(Dtos.UserResponse.from(saved));
  }

  @GetMapping("/users/options")
  public List<Dtos.UserOption> options() {
    return repo.findAll().stream().map(Dtos.UserOption::from).toList();
  }

  @GetMapping("/users/{id}")
  public Dtos.UserResponse get(@PathVariable("id") Long id, Authentication authentication) {
    User requester = currentUser(authentication);
    if (!requester.getId().equals(id) && !hasRole(authentication, User.Role.ADMIN)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas consulter ce profil.");
    }
    return Dtos.UserResponse.from(findUser(id));
  }

  @GetMapping("/users/{id}/exists")
  public ResponseEntity<Void> exists(@PathVariable("id") Long id) {
    if (!repo.existsById(id)) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable.");
    }
    return ResponseEntity.noContent().build();
  }

  @PutMapping("/users/{id}")
  public Dtos.UserResponse update(@PathVariable("id") Long id, @Valid @RequestBody Dtos.UpdateUserRequest request,
                                  Authentication authentication) {
    User requester = currentUser(authentication);
    boolean administrator = hasRole(authentication, User.Role.ADMIN);
    if (!requester.getId().equals(id) && !administrator) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que votre profil.");
    }
    if ((request.role() != null || request.actif() != null || request.password() != null) && !administrator) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul un administrateur peut modifier un rôle, l'état ou le mot de passe d'un compte.");
    }

    User user = findUser(id);
    User.Role previousRole = user.getRole();
    boolean previousActive = user.isActif();
    boolean demotingLastAdministrator = user.getRole() == User.Role.ADMIN
      && user.isActif()
      && ((request.role() != null && !User.Role.ADMIN.name().equals(request.role()))
        || Boolean.FALSE.equals(request.actif()));
    if (demotingLastAdministrator && repo.countByRoleAndActifTrue(User.Role.ADMIN) <= 1) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Le dernier administrateur actif ne peut pas être désactivé ou rétrogradé.");
    }

    user.setNom(request.nom().trim());
    user.setPrenom(request.prenom().trim());
    user.setTelephone(request.telephone());
    if (request.role() != null) {
      try {
        user.setRole(User.Role.valueOf(request.role()));
      } catch (IllegalArgumentException exception) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle invalide.");
      }
    }
    if (request.actif() != null) {
      user.setActif(request.actif());
    }
    if (request.password() != null) {
      user.setPassword(encoder.encode(request.password()));
    }
    User saved = repo.save(user);
    if (previousRole != saved.getRole()) {
      notifications.create(new NotificationDtos.CreateRequest(saved.getId(), Notification.Type.ACCOUNT_ROLE_UPDATED,
        "Rôle mis à jour", "Votre rôle a été modifié : " + saved.getRole().name() + ".",
        null, null, "/settings", null));
    }
    if (previousActive != saved.isActif()) {
      notifications.create(new NotificationDtos.CreateRequest(saved.getId(), Notification.Type.ACCOUNT_STATUS_UPDATED,
        saved.isActif() ? "Compte réactivé" : "Compte désactivé",
        saved.isActif() ? "Votre compte a été réactivé." : "Votre compte a été désactivé.",
        null, null, "/settings", null));
    }
    return Dtos.UserResponse.from(saved);
  }

  @DeleteMapping("/users/{id}")
  public ResponseEntity<Void> delete(@PathVariable("id") Long id, Authentication authentication) {
    requireAdmin(authentication);
    if (!repo.existsById(id)) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable.");
    }
    User user = findUser(id);
    if (user.getRole() == User.Role.ADMIN && user.isActif()
      && repo.countByRoleAndActifTrue(User.Role.ADMIN) <= 1) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Le dernier administrateur actif ne peut pas être désactivé.");
    }
    user.setActif(false);
    repo.save(user);
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/users/me")
  public Dtos.UserResponse me(Authentication authentication) {
    return Dtos.UserResponse.from(currentUser(authentication));
  }

  private User findUser(Long id) {
    return repo.findById(id)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
  }

  private User currentUser(Authentication authentication) {
    return repo.findByEmail(authentication.getName())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur authentifié introuvable."));
  }

  private void requireAdmin(Authentication authentication) {
    if (!hasRole(authentication, User.Role.ADMIN)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès réservé aux administrateurs.");
    }
  }

  private boolean hasRole(Authentication authentication, User.Role role) {
    String authority = "ROLE_" + role.name();
    return authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).anyMatch(authority::equals);
  }

  private String normalizeEmail(String email) {
    return email.trim().toLowerCase(Locale.ROOT);
  }
}
