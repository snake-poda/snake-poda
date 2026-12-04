-- SNAKE PODA — Esquema relacional (DDL exportado de dbdiagram.io, ver la guía UT5/UT6, sección 5.C)

CREATE TABLE "roles" (
  "id" serial PRIMARY KEY,
  "nombre" varchar(50) UNIQUE NOT NULL
);

CREATE TABLE "usuarios" (
  "id" serial PRIMARY KEY,
  "rol_id" int NOT NULL,
  "nombre" varchar(100) NOT NULL,
  "email" varchar(120) UNIQUE NOT NULL,
  "password_hash" varchar(255) NOT NULL,
  "creado_en" timestamp DEFAULT (now())
);

CREATE TABLE "organizaciones" (
  "id" serial PRIMARY KEY,
  "nombre" varchar(150) NOT NULL,
  "tipo" varchar(30) NOT NULL,
  "ciudad" varchar(80),
  "telefono" varchar(20),
  "email" varchar(120),
  "creado_en" timestamp DEFAULT (now())
);

CREATE TABLE "escenarios" (
  "id" serial PRIMARY KEY,
  "nombre" varchar(100) NOT NULL,
  "especie" varchar(80) NOT NULL,
  "altura_m" numeric(5,2) NOT NULL,
  "diametro_tronco_cm" numeric(5,1) NOT NULL,
  "num_ramas" int NOT NULL,
  "dificultad" varchar(10) NOT NULL
);

CREATE TABLE "configuraciones_robot" (
  "id" serial PRIMARY KEY,
  "nombre" varchar(50) UNIQUE NOT NULL,
  "num_modulos" int NOT NULL,
  "longitud_m" numeric(4,2) NOT NULL,
  "diametro_agarre_pulg" numeric(3,1) NOT NULL,
  "fuerza_corte_n" int NOT NULL
);

CREATE TABLE "simulaciones" (
  "id" serial PRIMARY KEY,
  "usuario_id" int,
  "escenario_id" int NOT NULL,
  "configuracion_id" int NOT NULL,
  "ramas_cortadas" int NOT NULL DEFAULT 0,
  "duracion_s" int NOT NULL,
  "exitosa" boolean NOT NULL DEFAULT true,
  "creado_en" timestamp DEFAULT (now())
);

CREATE TABLE "solicitudes_demo" (
  "id" serial PRIMARY KEY,
  "organizacion_id" int NOT NULL,
  "fecha_preferida" date,
  "mensaje" text,
  "estado" varchar(20) NOT NULL DEFAULT 'pendiente',
  "creado_en" timestamp DEFAULT (now())
);

CREATE TABLE "auditoria" (
  "id" bigserial PRIMARY KEY,
  "usuario_id" int,
  "accion" varchar(50) NOT NULL,
  "tabla_afectada" varchar(50) NOT NULL,
  "registro_id" int,
  "ip_origen" varchar(45),
  "creado_en" timestamp DEFAULT (now())
);

ALTER TABLE "usuarios" ADD FOREIGN KEY ("rol_id") REFERENCES "roles" ("id");

ALTER TABLE "simulaciones" ADD FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id");

ALTER TABLE "simulaciones" ADD FOREIGN KEY ("escenario_id") REFERENCES "escenarios" ("id");

ALTER TABLE "simulaciones" ADD FOREIGN KEY ("configuracion_id") REFERENCES "configuraciones_robot" ("id");

ALTER TABLE "solicitudes_demo" ADD FOREIGN KEY ("organizacion_id") REFERENCES "organizaciones" ("id");

ALTER TABLE "auditoria" ADD FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id");
