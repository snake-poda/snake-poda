-- Crea un usuario y una base EXCLUSIVOS para SNAKE PODA.
-- Se ejecuta UNA sola vez, como superusuario (postgres):
--
--   psql -U postgres -f sql/00_crear_bd.sql
--
-- No toca ninguna otra base del servidor. El usuario "snakepoda" solo es dueño de la
-- base "snakepoda" y no tiene permisos para modificar las bases de otros proyectos.

CREATE ROLE snakepoda LOGIN PASSWORD 'snakepoda';
CREATE DATABASE snakepoda OWNER snakepoda ENCODING 'UTF8';
