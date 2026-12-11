const db = require('../../config/db');

// Quita tabs/saltos (los datos viejos traen "BANESCO\t\t\t") y espacios de los extremos
const limpio = (col) => `TRIM(REPLACE(REPLACE(REPLACE(${col}, CHAR(9), ''), CHAR(10), ''), CHAR(13), ''))`;

// Depósito ya registrado con el mismo banco y número de referencia, o null.
// Sin banco o sin referencia (efectivo) no hay nada que comparar.
// Los depósitos de recibos anulados no cuentan: esa referencia se puede volver a usar.
// La collation es _ci, así que 'banesco' = 'BANESCO'.
const referenciaRepetida = async (TxBanco, NuDeposito, conn = db) => {
    const banco = String(TxBanco ?? '').replace(/[\t\r\n]/g, '').trim();
    const ref = String(NuDeposito ?? '').replace(/[\t\r\n]/g, '').trim();
    if (!banco || !ref) return null;

    const [rows] = await conn.query(
        `SELECT d.NoRecibo, d.NoContrato, DATE_FORMAT(d.Fecha, '%d/%m/%Y') AS Fecha
         FROM depositos d
         LEFT JOIN recibopago r ON r.NoRecibo = d.NoRecibo
         WHERE ${limpio('d.TxBanco')} = ? AND ${limpio('d.NuDeposito')} = ?
           AND (r.Anulado IS NULL OR r.Anulado <> '1')
         LIMIT 1`,
        [banco, ref]
    );
    return rows[0] ?? null;
};

const mensajeRepetida = (TxBanco, NuDeposito, previo) =>
    `La referencia ${String(NuDeposito).trim()} del banco ${String(TxBanco).trim()} ya fue registrada` +
    ` (recibo N° ${previo.NoRecibo}, contrato ${previo.NoContrato}, ${previo.Fecha}).`;

// Respuesta 409 lista para los controllers; devuelve true si ya respondió
const rechazarSiRepetida = async (res, TxBanco, NuDeposito, conn = db) => {
    const previo = await referenciaRepetida(TxBanco, NuDeposito, conn);
    if (!previo) return false;
    res.status(409).json({
        status: 'error',
        code: 'REFERENCIA_DUPLICADA',
        message: mensajeRepetida(TxBanco, NuDeposito, previo)
    });
    return true;
};

module.exports = { referenciaRepetida, mensajeRepetida, rechazarSiRepetida };
