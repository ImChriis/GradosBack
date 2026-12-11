const db = require('../../config/db');
const audit = require('../audit/auditService');
const { referenciaRepetida, mensajeRepetida } = require('./referenciaUnica');

// GET /banks/referencia?TxBanco=BANESCO&NuDeposito=10
// El front lo usa al agregar un abono, antes de guardar el recibo.
exports.checkReferencia = async (req, res) => {
    const { TxBanco, NuDeposito } = req.query;
    try {
        const previo = await referenciaRepetida(TxBanco, NuDeposito);
        res.json(previo
            ? { repetida: true, message: mensajeRepetida(TxBanco, NuDeposito, previo) }
            : { repetida: false });
    } catch (error) {
        console.error('Error al validar la referencia bancaria:', error);
        res.status(500).json({ status: 'error', message: 'Error al validar la referencia bancaria' });
    }
};

exports.getBanks = async (req, res) => {
    try{
        const sql = 'SELECT * FROM bancos';
        const [rows] = await db.query(sql);
        res.json(rows);
    }catch (error){
        console.error('Error fetching banks:', error);
        res.status(500).json({ error: 'Internal Server Error' })
    }
}

exports.addBank = async (req, res) => {
    const { bancos, codigo, status } = req.body;

    if(!bancos){
        return res.status(400).json({ error: 'Missing required field: Bancos is mandatory' });
    }

    try{
        const sql = 'INSERT INTO bancos (bancos, codigo, status) VALUES (?, ?, ?)';
        const [rows] = await db.query(sql, [bancos, codigo, status]);

        audit.auditarInsert({
            tabla: 'bancos',
            idRegistro: rows.insertId,
            datos: { bancos, codigo, status }
        });

        res.status(201).json({
            message: 'Bank added successfully',
            bankId: rows.insertId
        })
    }catch(error){
        console.error('Error adding bank: ', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}

exports.updateBank = async (req, res) => {
    const { id } = req.params;
    const { bancos, codigo, status } = req.body || {};

    if(!id || !bancos){
        return res.status(400).json({ error: 'Missing required fields: id and Bancos are mandatory' });
    }

    try{
        const antes = await audit.antesDe('SELECT * FROM bancos WHERE id = ?', [id]);

        const sql = 'UPDATE bancos SET bancos = ?, codigo = ?, status = ? WHERE id = ?';
        const [rows] = await db.query(sql, [bancos, codigo, status, id]);
        
        if(rows.affectedRows === 0){
            return res.status(404).json({ error: 'Bank not found or no changes made' });
        }

        audit.auditarUpdate({
            tabla: 'bancos',
            idRegistro: id,
            antes,
            despues: { bancos, codigo, status }
        });

        res.json({ message: 'Bank updated successfully' });
    }catch (error){
        console.error('Error updating bank: ', error);
        
        if(error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'The new bank name is already in use' })
        }
        
        res.status(500).json({ error: 'Internal Server Error' });
    }
}

