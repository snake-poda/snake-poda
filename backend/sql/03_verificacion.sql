-- SNAKE PODA — Consultas de verificación (QA), guía UT5/UT6 sección 5.E.
-- También se pueden ejecutar automáticamente con: npm run db:verificar

-- Prueba de llaves foráneas: une simulaciones con sus escenarios y configuraciones
SELECT s.id, e.especie, e.altura_m, c.nombre AS configuracion,
       s.ramas_cortadas, s.duracion_s, s.exitosa
FROM simulaciones s
JOIN escenarios e ON e.id = s.escenario_id
JOIN configuraciones_robot c ON c.id = s.configuracion_id
ORDER BY s.creado_en DESC;

-- Debe FALLAR (escenario 99 no existe): confirma que la FK está activa
INSERT INTO simulaciones (escenario_id, configuracion_id, duracion_s)
VALUES (99, 1, 10);
