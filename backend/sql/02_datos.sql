-- SNAKE PODA — Datos iniciales (guía UT5/UT6, sección 5.D) + cuentas de prueba.

INSERT INTO roles (nombre) VALUES ('administrador'), ('operador'), ('visitante');

INSERT INTO configuraciones_robot (nombre, num_modulos, longitud_m, diametro_agarre_pulg, fuerza_corte_n) VALUES
  ('Básica', 4, 2.00, 2.0, 1500),
  ('Estándar', 6, 3.00, 2.5, 2200),
  ('Extendida', 8, 4.00, 3.0, 3000);

INSERT INTO escenarios (nombre, especie, altura_m, diametro_tronco_cm, num_ramas, dificultad) VALUES
  ('Eucalipto de avenida', 'Eucalipto', 25.00, 60.0, 12, 'alta'),
  ('Pino de parque', 'Pino', 18.00, 45.0, 10, 'media'),
  ('Molle de plaza', 'Molle', 10.00, 35.0, 8, 'baja'),
  ('Jacarandá urbano', 'Jacarandá', 12.00, 30.0, 9, 'media');

-- Cuentas de prueba (solo para desarrollo). Contraseñas cifradas con bcrypt:
--   admin@snakepoda.com    / admin123     (administrador)
--   operador@snakepoda.com / operador123  (operador)
--   cliente@demo.com       / cliente123   (visitante)
INSERT INTO usuarios (rol_id, nombre, email, password_hash) VALUES
  ((SELECT id FROM roles WHERE nombre = 'administrador'), 'Administrador', 'admin@snakepoda.com',
   '$2b$10$.p/KlT/bQm6iLlA5xmb3cOsGnk95w3x72hIHlZeRzy8Y.xrvt8iKq'),
  ((SELECT id FROM roles WHERE nombre = 'operador'), 'Operador Demo', 'operador@snakepoda.com',
   '$2b$10$FX43R6VAjn6aLkOTCbJwtuBzNyEecLrKHf.q3CcusugcXQFapyHJC'),
  ((SELECT id FROM roles WHERE nombre = 'visitante'), 'Cliente Demo', 'cliente@demo.com',
   '$2b$10$Xdv.rvgj9rupsOp1Mob46uiitoUcDrpKYZZnio/KeeaahsHzyjaPi');
