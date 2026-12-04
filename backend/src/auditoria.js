/**
 * Deja constancia de una acción en la tabla auditoria (UT6: Auditoría).
 * "db" puede ser el pool o el cliente de una transacción, para que el registro
 * se guarde junto con el cambio que describe.
 */
export async function registrarAuditoria(db, req, { accion, tabla, registroId = null, usuarioId }) {
  await db.query(
    `INSERT INTO auditoria (usuario_id, accion, tabla_afectada, registro_id, ip_origen)
     VALUES ($1, $2, $3, $4, $5)`,
    [usuarioId ?? req.usuario?.id ?? null, accion, tabla, registroId, req.ip?.slice(0, 45) ?? null],
  )
}
