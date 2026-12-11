// =================================================================
//  PLANILLAS DE CONTRATO DIGITALIZADAS (las mismas hojas que se llenan a mano)
//  POST /reports/contractForm { NoContrato, tipo: 'ACTO' | 'ANILLO', CodigoActo? }
//
//  Se llena con lo que guarda la BD. Los campos que el sistema no guarda
//  (piedra, bisel, laterales, iniciales, etc.) quedan en línea para escribirlos a mano.
// =================================================================
const PDFDocument = require('pdfkit');
const path = require('path');
const db = require('../../config/db');

const LOGO = path.join(__dirname, 'logo.png');
const EMPRESA = "GRADO'S DE VENEZUELA, C.A.";
const RIF = 'RIF: J-30591547-4';
const SERVICIOS = 'Anillos de Graduación (10k, 14k y 18k), Medallas, Botones, Placas de Reconocimiento, ' +
    'Fotografía, Álbumes, Diplomas, Togas y Birretes, Video Grabaciones, Protocolo y Logística.';
const DIRECCION = 'Av. Dr. Paúl Moreno, C.C. Doral Center Mall, Planta Alta, local MLPA-49. ' +
    'Telefax: (0261) 7434486 / 0426 1669044';
const CONTACTO = 'www.gradosdevenezuela.com  |  info.gradosdevzla@gmail.com  |  @gradosdevzla';

const CONDICIONES_ACTO = [
    null, // la 1 se arma con el lugar del acto
    "El precio del acto y contenido del paquete, son los estipulados en el presupuesto emitido por Grado's de Venezuela, C.A.",
    'De no cumplir la Promoción con los participantes mínimos requeridos o estipulados en el presupuesto inicial, ' +
        'Grados de Venezuela, C.A. se reserva el derecho de modificar el precio establecido en el contrato individual, ' +
        'hasta cubrir con el precio global.',
    'En caso de que el Cliente por causas ajenas a Grados de Venezuela, C.A. decida no participar en el evento, ' +
        'la Empresa no devuelve o traspasa el dinero abonado, ya que forma parte de los costos administrativos previos al evento.',
    'Para todos los efectos, El Cliente se adhiere sin coacción alguna, a las condiciones aquí establecidas.'
];

const CONDICIONES_ANILLO = [
    'El precio de venta y la fecha de entrega estipulado en este contrato, quedan sujetos al cumplimiento en el pago ' +
        'de las cuotas establecidas, en cuanto al monto y fechas fijadas; de lo contrario la Empresa se reserva el derecho ' +
        'de modificar los precios de la mercancía en atención al comportamiento del precio del oro y/o dólar en el mercado; ' +
        'y la fecha de entrega.',
    'La fecha tope para la cancelación y retiro de la mercancía es la señalada en el Contrato. Se concederá una prórroga ' +
        'de sesenta (60) días continuos a partir de la fecha, siempre y cuando el cliente tenga cancelado el 50% del valor ' +
        'de la mercancía. Pasado este lapso sin que el cliente haya procedido a la cancelación total, el presente Contrato ' +
        'se resuelve y la Empresa se reserva el derecho de disponer del dinero y de la mercancía.',
    'El cliente que no haya procedido a la cancelación de las cuotas establecidas en el presente contrato, la Empresa ' +
        'se reserva el derecho de resolver dicho Contrato y de disponer del dinero de la mercancía.',
    'En ningún caso la Empresa devolverá o traspasará a otro particular el dinero abonado.',
    'Para el retiro de la mercancía debe llamar 72 horas antes a nuestra oficina.',
    'No se aceptan cheques como pago final para la entrega de mercancía.',
    'Puede depositar en las Cuentas Corrientes Nros. BANESCO 086-1-13950-6 y B.O.D. 0003495035, a nombre de ' +
        "GRADO'S DE VENEZUELA, C.A. (y notificar a nuestras oficinas).",
    'Para todos los efectos me adhiero a las condiciones aquí establecidas, las cuales conozco íntegramente.'
];

// Montos: los de `contratos` son varchar venezolano ("1.400,00"); los de actos son double
const parseMonto = (v) => {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return v;
    const n = parseFloat(String(v).trim().replace(/\s/g, '').replace(/\./g, '').replace(/,/g, '.'));
    return isNaN(n) ? 0 : n;
};
const monto = (v) => new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v) || 0);

// 'YYYY-MM-DD' -> 'DD/MM/YYYY'; las fechas vacías del sistema viejo vienen como 1900-01-01
const fecha = (f) => (!f || f < '1901' ? '' : f.split('-').reverse().join('/'));

const UNIDADES = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ',
    'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE',
    'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const DECENAS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS',
    'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

const menorDeMil = (n) => {
    if (n === 100) return 'CIEN';
    const c = Math.floor(n / 100), r = n % 100;
    const resto = r < 30 ? UNIDADES[r] : DECENAS[Math.floor(r / 10)] + (r % 10 ? ` Y ${UNIDADES[r % 10]}` : '');
    return [CENTENAS[c], resto].filter(Boolean).join(' ');
};

const enteroALetras = (n) => {
    if (n === 0) return 'CERO';
    const millones = Math.floor(n / 1e6), miles = Math.floor((n % 1e6) / 1000), resto = n % 1000;
    return [
        millones ? (millones === 1 ? 'UN MILLÓN' : `${enteroALetras(millones)} MILLONES`) : '',
        miles ? (miles === 1 ? 'MIL' : `${menorDeMil(miles)} MIL`) : '',
        resto ? menorDeMil(resto) : ''
    ].filter(Boolean).join(' ').replace(/UNO MIL/g, 'UN MIL').replace(/UNO MILLONES/g, 'UN MILLONES');
};

// 1250.5 -> 'MIL DOSCIENTOS CINCUENTA CON 50/100'
const montoEnLetras = (v) => {
    const cent = Math.round((Number(v) || 0) * 100);
    return `${enteroALetras(Math.floor(cent / 100))} CON ${String(cent % 100).padStart(2, '0')}/100`;
};

const txt = (v) => String(v ?? '').replace(/[\t\r\n]/g, ' ').trim();

// ---------------------------------------------------------------- datos

const pagosDe = async (filtro, params, NoContrato) => {
    const [recibos] = await db.query(
        `SELECT NoRecibo, DATE_FORMAT(FeRecibo, '%Y-%m-%d') AS FeRecibo, TpRecibo, MnRecibo
         FROM recibopago WHERE ${filtro} AND (Anulado IS NULL OR Anulado <> '1')
         ORDER BY FeRecibo ASC, NoRecibo ASC`,
        params
    );
    let deposito = null;
    if (recibos.length) {
        const [dep] = await db.query(
            `SELECT TipoOperacion, TxBanco, NuDeposito FROM depositos
             WHERE NoContrato = ? AND NoRecibo = ? ORDER BY id ASC LIMIT 1`,
            [NoContrato, recibos[0].NoRecibo]
        );
        deposito = dep[0] ?? null;
    }
    return { recibos, deposito };
};

const cargarActo = async (NoContrato, CodigoActo) => {
    const [rows] = await db.query(
        `SELECT d.CodigoActo, d.NoContrato, d.NuCedula, d.Nombre, d.Txcontacto, d.MnContrato, d.MnDescuento,
                d.MnInicial, d.chemise, DATE_FORMAT(d.fecha, '%Y-%m-%d') AS fecha,
                DATE_FORMAT(a.Fecha, '%Y-%m-%d') AS FechaActo, a.Hora, a.siglas, a.titulo, a.especialidad,
                (SELECT i.nbinstitucion FROM instituciones i WHERE i.CodigoInst = a.CodigoInst LIMIT 1) AS institucion,
                (SELECT l.TxLugar FROM lugaracto l WHERE l.CoLugar = a.CoLugar LIMIT 1) AS lugar,
                c.txtelefono, c.txcelular
         FROM deactosgrados d
         LEFT JOIN actosgrados a ON a.CodigoActo = d.CodigoActo
         LEFT JOIN clientes c ON c.nucedula = d.NuCedula
         WHERE d.NoContrato = ? ${CodigoActo ? 'AND d.CodigoActo = ?' : ''}
         ORDER BY d.id DESC LIMIT 1`,
        CodigoActo ? [NoContrato, CodigoActo] : [NoContrato]
    );
    if (!rows.length) return null;
    const c = rows[0];
    const pagos = await pagosDe('NoContrato = ? AND CodigoActo = ? AND NuCedula = ?', [NoContrato, c.CodigoActo, c.NuCedula], NoContrato);
    return { ...c, ...pagos };
};

const cargarAnillo = async (NoContrato) => {
    const [rows] = await db.query(
        `SELECT c.*, DATE_FORMAT(c.feinicio, '%Y-%m-%d') AS feinicio, DATE_FORMAT(c.FeFin, '%Y-%m-%d') AS FeFin,
                cl.txnombre, cl.txdireccion, cl.txtelefono, cl.txcelular
         FROM contratos c
         LEFT JOIN clientes cl ON cl.nucedula = c.nucedula
         WHERE c.NoContrato = ?
         ORDER BY c.id DESC LIMIT 1`,
        [NoContrato]
    );
    if (!rows.length) return null;
    const c = rows[0];
    const pagos = await pagosDe('NoContrato = ? AND NuCedula = ? AND (CodigoActo IS NULL OR CodigoActo = 0)', [NoContrato, c.nucedula], NoContrato);
    return { ...c, ...pagos };
};

// ---------------------------------------------------------------- dibujo

// Campo "Etiqueta: valor____" sobre una línea; devuelve la x donde termina
const campo = (doc, label, valor, x, y, ancho, opts = {}) => {
    const size = opts.size ?? 9;
    doc.font('Helvetica-Bold').fontSize(size).fillColor('#000');
    const wl = doc.widthOfString(label) + 4;
    doc.text(label, x, y, { lineBreak: false });
    doc.moveTo(x + wl, y + size + 1).lineTo(x + ancho, y + size + 1).lineWidth(0.5).strokeColor('#555').stroke();
    doc.font('Helvetica').fontSize(size).fillColor('#00205b')
        .text(txt(valor), x + wl + 2, y, { width: ancho - wl - 4, lineBreak: false, ellipsis: true });
    doc.fillColor('#000');
    return x + ancho;
};

const casilla = (doc, label, marcada, x, y) => {
    doc.rect(x, y, 8, 8).lineWidth(0.6).strokeColor('#000').stroke();
    if (marcada) doc.font('Helvetica-Bold').fontSize(8).fillColor('#00205b').text('X', x + 1.5, y + 0.5, { lineBreak: false });
    doc.font('Helvetica').fontSize(9).fillColor('#000').text(label, x + 11, y, { lineBreak: false });
    return x + 11 + doc.widthOfString(label) + 10;
};

const encabezado = (doc, titulo, NoContrato, x, ancho) => {
    try { doc.image(LOGO, x, 24, { width: 58 }); } catch (e) { /* sin logo */ }
    doc.font('Helvetica-Bold').fontSize(13).text(EMPRESA, x + 68, 26, { width: ancho - 190, lineBreak: false });
    doc.font('Helvetica').fontSize(8).text(RIF, x + 68, 42, { lineBreak: false });
    doc.fontSize(7).text(SERVICIOS, x + 68, 53, { width: ancho - 190 });
    doc.fontSize(7).text(DIRECCION, x + 68, doc.y + 2, { width: ancho - 190 });

    // Número de contrato en recuadro rojo, como en la hoja impresa
    doc.rect(x + ancho - 112, 26, 112, 40).lineWidth(1).strokeColor('#b00020').stroke();
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#b00020').text('CONTRATO N°', x + ancho - 112, 31, { width: 112, align: 'center' });
    doc.fontSize(16).text(String(NoContrato).padStart(6, '0'), x + ancho - 112, 43, { width: 112, align: 'center' });
    doc.fillColor('#000').strokeColor('#000');

    const y = Math.max(doc.y, 70) + 10;
    doc.rect(x, y, ancho, 18).fill('#1f3a8a');
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#fff').text(titulo, x, y + 4, { width: ancho, align: 'center' });
    doc.fillColor('#000');
    return y + 28;
};

const condiciones = (doc, lista, x, y, ancho, size) => {
    doc.font('Helvetica-Bold').fontSize(10).text('CONDICIONES DEL CONTRATO', x, y);
    y = doc.y + 3;
    lista.forEach((t, i) => {
        doc.font('Helvetica').fontSize(size).text(`${i + 1}.- ${t}`, x, y, { width: ancho, align: 'justify' });
        y = doc.y + 2;
    });
    return y;
};

const firmas = (doc, x, y, ancho, izquierda, derecha) => {
    const w = ancho / 2 - 40;
    [[x, izquierda], [x + ancho / 2 + 40, derecha]].forEach(([fx, lineas]) => {
        doc.moveTo(fx, y).lineTo(fx + w, y).lineWidth(0.6).strokeColor('#000').stroke();
        doc.font('Helvetica-Bold').fontSize(8.5).text(lineas.join('\n'), fx, y + 4, { width: w, align: 'center' });
    });
};

const tipoPago = (dep) => {
    const t = txt(dep?.TipoOperacion).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return {
        efectivo: t.includes('EFECTIVO'),
        cheque: t.includes('CHEQUE'),
        debito: t.includes('DEBITO'),
        otro: t && !/EFECTIVO|CHEQUE|DEBITO/.test(t) ? txt(dep.TipoOperacion) : ''
    };
};

// Carta horizontal, igual que la hoja de acto
const dibujarActo = (doc, c) => {
    const x = 36, ancho = 792 - 72;
    let y = encabezado(doc, 'CONTRATO INDIVIDUAL - ACTO DE IMPOSICIÓN Y/O GRADO', c.NoContrato, x, ancho) + 6;
    const fila = 30;
    const inicial = parseMonto(c.MnInicial);
    const precio = parseMonto(c.MnContrato) - parseMonto(c.MnDescuento);

    campo(doc, 'Fecha:', fecha(c.fecha), x, y, 180);
    campo(doc, 'Código del Acto:', c.CodigoActo, x + 200, y, 220);
    campo(doc, 'Por:', monto(inicial), x + ancho - 200, y, 200);
    y += fila;
    campo(doc, 'Instituto / Universidad:', c.institucion || c.siglas, x, y, 400);
    campo(doc, 'Especialidad:', [c.titulo, c.especialidad].map(txt).filter(Boolean).join(' '), x + 420, y, ancho - 420);
    y += fila;
    campo(doc, 'Hemos recibido de:', c.Nombre, x, y, 470);
    campo(doc, 'C.I.:', c.NuCedula, x + 490, y, ancho - 490);
    y += fila;
    campo(doc, 'La cantidad de:', inicial ? montoEnLetras(inicial) : '', x, y, ancho);
    y += fila;
    let cx = x;
    doc.font('Helvetica-Bold').fontSize(9).text('Por concepto de:', cx, y, { lineBreak: false });
    cx = casilla(doc, 'INICIAL DEL ACTO', inicial > 0, cx + doc.widthOfString('Por concepto de:') + 8, y);
    campo(doc, 'Talla:', c.chemise, cx + 10, y, 110);
    campo(doc, 'Telf. Fijo:', c.txtelefono, x + 340, y, 180);
    campo(doc, 'Telf. Móvil:', c.txcelular || c.Txcontacto, x + 540, y, ancho - 540);
    y += fila;

    const p = tipoPago(c.deposito);
    doc.font('Helvetica-Bold').fontSize(9).text('Forma de Pago:', x, y, { lineBreak: false });
    cx = casilla(doc, 'Efectivo', p.efectivo, x + 80, y);
    cx = casilla(doc, 'Cheque No.', p.cheque, cx, y);
    cx = campo(doc, '', p.cheque ? c.deposito.NuDeposito : '', cx - 6, y, 90);
    cx = casilla(doc, 'Débito', p.debito, cx + 10, y);
    cx = campo(doc, 'Otro:', p.otro ? `${p.otro} ${txt(c.deposito?.NuDeposito)}` : '', cx, y, 190);
    campo(doc, 'Banco:', p.efectivo ? '' : c.deposito?.TxBanco, cx + 10, y, x + ancho - cx - 10);
    y += fila + 6;

    const lugar = [txt(c.lugar), fecha(c.FechaActo) && `el ${fecha(c.FechaActo)}`, txt(c.Hora) && `a las ${txt(c.Hora)}`]
        .filter(Boolean).join(' ');
    const lista = [...CONDICIONES_ACTO];
    lista[0] = `El acto se realizará en: ${lugar || '______________________________'}.`;
    y = condiciones(doc, lista, x, y, ancho, 9.5) + 24;

    campo(doc, 'Precio del acto:', monto(precio), x, y, 230, { size: 10 });
    campo(doc, 'RESTA:', monto(Math.max(0, precio - inicial)), x, y + 30, 230, { size: 10 });
    firmas(doc, x + 260, y + 44, ancho - 260,
        ['EL CLIENTE', 'ACEPTO CONFORME', `C.I.V. ${txt(c.NuCedula)}`],
        ['RECIBÍ CONFORME', "POR GRADO'S DE VENEZUELA"]);
};

const INCLUYE = [
    ['inmedalla', 'Medalla'], ['inestuche', 'Estuche'], ['incinta', 'Cinta'], ['inbotoninst', 'Botón institucional'],
    ['inbotesp', 'Botón especialidad'], ['indiploma', 'Diploma'], ['inportadip', 'Porta diploma'],
    ['inalbumesp', 'Álbum'], ['inalbumsenc', 'Álbum sencillo'], ['inllavero', 'Llavero'],
    ['inportanombre', 'Porta nombre'], ['infotografia', 'Fotografía'], ['intoga', 'Toga'], ['invideo', 'Video'],
    ['inplaca', 'Placa'], ['Inotroreg', 'Otro']
];

// Carta vertical, igual que la hoja de anillo
const dibujarAnillo = (doc, c) => {
    const x = 36, ancho = 612 - 72;
    let y = encabezado(doc, 'CONTRATO INDIVIDUAL - ANILLO DE GRADUACIÓN', c.NoContrato, x, ancho);
    const fila = 20;
    const mitad = ancho / 2;
    const precio = parseMonto(c.mncontrato) - parseMonto(c.mndescuento);

    campo(doc, 'Instituto / Universidad:', c.siglas, x, y, mitad - 10);
    campo(doc, 'Especialidad:', [c.titulo, c.especialidad].map(txt).filter(Boolean).join(' '), x + mitad, y, mitad);
    y += fila;
    campo(doc, 'Fecha:', fecha(c.feinicio), x, y, 150);
    let cx = x + 165;
    cx = casilla(doc, 'F', false, cx, y);
    cx = casilla(doc, 'M', false, cx, y);
    campo(doc, 'Prom.:', '', cx, y, 120);
    campo(doc, 'Talonario No.:', '', x + ancho - 140, y, 140);
    y += fila;
    campo(doc, 'Nombre y Apellidos:', c.txnombre, x, y, ancho - 190);
    campo(doc, 'C.I.:', c.nucedula, x + ancho - 175, y, 175);
    y += fila;
    campo(doc, 'Dirección:', c.txdireccion, x, y, ancho);
    y += fila;
    campo(doc, 'Telf. Hab.:', c.txtelefono, x, y, mitad - 10);
    campo(doc, 'Cel.:', c.txcelular, x + mitad, y, mitad);
    y += fila + 4;

    doc.font('Helvetica-Bold').fontSize(10).text('DATOS DEL ANILLO', x, y);
    y += 15;
    const k = txt(c.kilate).toUpperCase().replace(/\s/g, '');
    campo(doc, 'Modelo:', c.modelo, x, y, 170);
    doc.font('Helvetica-Bold').fontSize(9).text('Kilataje:', x + 180, y, { lineBreak: false });
    cx = x + 225;
    [['10', '10'], ['14', '14'], ['18', '18'], ['Plata', 'PLATA']].forEach(([l, v]) => {
        cx = casilla(doc, l, k.startsWith(v), cx, y);
    });
    campo(doc, 'Medida:', c.medida, cx, y, x + ancho - cx);
    y += fila;
    campo(doc, 'Piedra:', '', x, y, 170);
    campo(doc, 'Bisel:', '', x + 180, y, 200);
    campo(doc, 'Peso:', parseMonto(c.peso) ? c.peso : '', x + 390, y, ancho - 390);
    y += fila;
    campo(doc, 'No.:', '', x, y, 110);
    campo(doc, 'SGN:', '', x + 120, y, 140);
    campo(doc, 'No. Zirc.:', [c.cazirc, Number(c.tpzirc) ? c.tpzirc : ''].map(txt).filter(Boolean).join(' '), x + 270, y, 130);
    doc.font('Helvetica-Bold').fontSize(9).text('Ahumado:', x + 410, y, { lineBreak: false });
    cx = casilla(doc, 'SI', false, x + 460, y);
    casilla(doc, 'NO', false, cx, y);
    y += fila;
    campo(doc, 'Lateral (D):', '', x, y, mitad - 10);
    campo(doc, 'Lateral (I):', '', x + mitad, y, mitad);
    y += fila;
    campo(doc, 'Iniciales:', '', x, y, mitad - 10);
    campo(doc, 'Año:', '', x + mitad, y, 120);
    campo(doc, 'Entrega:', fecha(c.FeFin), x + mitad + 130, y, mitad - 130);
    y += fila;
    campo(doc, 'Incluye:', INCLUYE.filter(([col]) => String(c[col]) === '1').map(([, l]) => l).join(', '), x, y, ancho);
    y += fila;
    campo(doc, 'Observación:', c.TxObservacion, x, y, ancho);
    y += fila + 4;

    // Pagos (izquierda) y recuadro para el dibujo (derecha)
    const inicial = c.recibos.find(r => txt(r.TpRecibo).toUpperCase() === 'I') ?? null;
    const cuotas = c.recibos.filter(r => r !== inicial);
    const yPagos = y;
    campo(doc, 'Precio:', monto(precio), x, y, 260);
    y += fila;
    campo(doc, 'Cuota Inicial:', parseMonto(c.mninicial) ? monto(parseMonto(c.mninicial)) : '', x, y, 160);
    campo(doc, 'Fecha:', fecha(inicial?.FeRecibo), x + 165, y, 95);
    y += fila;
    doc.font('Helvetica-Bold').fontSize(10).text('CUOTAS', x, y);
    y += 14;
    const nCuotas = Math.max(5, cuotas.length);
    for (let i = 0; i < nCuotas; i++) {
        const q = cuotas[i];
        campo(doc, `${i + 1}. Cuota:`, q ? monto(q.MnRecibo) : '', x, y, 160);
        campo(doc, 'Fecha:', fecha(q?.FeRecibo), x + 165, y, 95);
        y += 17;
    }
    campo(doc, 'Saldo:', monto(parseMonto(c.mnsaldo)), x, y, 260);
    y += fila;

    doc.font('Helvetica-Bold').fontSize(10).text('DIBUJO', x + 290, yPagos, { width: ancho - 290, align: 'center' });
    doc.rect(x + 290, yPagos + 14, ancho - 290, Math.max(y - yPagos - 22, 120)).lineWidth(0.6).stroke();
    y = Math.max(y, yPagos + 14 + 120) + 6;

    y = condiciones(doc, CONDICIONES_ANILLO, x, y, ancho, 7.5);
    firmas(doc, x, Math.max(y + 26, 712), ancho,
        ['EL CLIENTE', `C.I. N° ${txt(c.nucedula)}`],
        ["LA EMPRESA", "GRADO'S DE VENEZUELA, C.A."]);
};

exports.contractForm = async (req, res) => {
    const NoContrato = Number(req.body?.NoContrato);
    const { tipo, CodigoActo } = req.body || {};

    if (!NoContrato) {
        return res.status(400).json({ status: 'error', message: 'Número de contrato inválido.' });
    }
    if (tipo !== 'ACTO' && tipo !== 'ANILLO') {
        return res.status(400).json({ status: 'error', message: 'Debe indicar si el contrato es de Acto o de Anillo.' });
    }

    try {
        const c = tipo === 'ACTO' ? await cargarActo(NoContrato, Number(CodigoActo) || null) : await cargarAnillo(NoContrato);
        if (!c) {
            return res.status(404).json({
                status: 'error',
                message: `No se encontró el contrato de ${tipo === 'ACTO' ? 'acto' : 'anillo'} N° ${NoContrato}.`
            });
        }

        const doc = new PDFDocument({
            size: 'LETTER',
            layout: tipo === 'ACTO' ? 'landscape' : 'portrait',
            margin: 0
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename=contrato-${tipo.toLowerCase()}-${NoContrato}.pdf`);
        doc.pipe(res);

        if (tipo === 'ACTO') dibujarActo(doc, c); else dibujarAnillo(doc, c);

        doc.font('Helvetica').fontSize(7).fillColor('#555')
            .text(CONTACTO, 0, doc.page.height - 22, { width: doc.page.width, align: 'center', lineBreak: false });
        doc.end();
    } catch (error) {
        console.error('Error al generar la planilla del contrato:', error);
        if (!res.headersSent) {
            res.status(500).json({ status: 'error', message: 'Error interno al generar el contrato.' });
        }
    }
};

exports.montoEnLetras = montoEnLetras;
