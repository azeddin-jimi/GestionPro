package com.gestionpro.user;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Locale;

@Component
public class InitialAdminInitializer implements ApplicationRunner {
  private static final Logger logger = LoggerFactory.getLogger(InitialAdminInitializer.class);

  private final UserRepository users;
  private final PasswordEncoder passwordEncoder;
  private final String email;
  private final String password;
  private final String firstName;
  private final String lastName;

  public InitialAdminInitializer(
      UserRepository users,
      PasswordEncoder passwordEncoder,
      @Value("${gestionpro.initial-admin.email:}") String email,
      @Value("${gestionpro.initial-admin.password:}") String password,
      @Value("${gestionpro.initial-admin.first-name:GestionPro}") String firstName,
      @Value("${gestionpro.initial-admin.last-name:Administrator}") String lastName) {
    this.users = users;
    this.passwordEncoder = passwordEncoder;
    this.email = email.trim().toLowerCase(Locale.ROOT);
    this.password = password;
    this.firstName = firstName.trim();
    this.lastName = lastName.trim();
  }

  @Override
  public void run(ApplicationArguments args) {
    if (email.isBlank() && password.isBlank()) {
      return;
    }
    if (email.isBlank() || password.isBlank() || password.length() < 12) {
      throw new IllegalStateException(
          "Configure both GESTIONPRO_INITIAL_ADMIN_EMAIL and a password of at least 12 characters.");
    }

    User administrator = users.findByEmail(email).orElseGet(() -> {
      User created = new User();
      created.setEmail(email);
      created.setNom(lastName.isBlank() ? "Administrator" : lastName);
      created.setPrenom(firstName.isBlank() ? "GestionPro" : firstName);
      created.setPassword(passwordEncoder.encode(password));
      created.setRole(User.Role.ADMIN);
      logger.info("Created the configured initial administrator account.");
      return users.save(created);
    });

    if (administrator.getRole() != User.Role.ADMIN) {
      administrator.setRole(User.Role.ADMIN);
      administrator.setPassword(passwordEncoder.encode(password));
      administrator.setActif(true);
      users.save(administrator);
      logger.info("Promoted the configured initial account to administrator.");
    } else if (!administrator.isActif()) {
      administrator.setActif(true);
      users.save(administrator);
      logger.info("Reactivated the configured initial administrator account.");
    }
  }
}
