const express = require('express');
const cors = require('cors');
const db = require('./src/config/db');
const authRoutes = require('./src/modules/auth/authRoutes');
const clientsRoutes = require('./src/modules/clients/clientsRoutes');
const specialitiesRoutes = require('./src/modules/specialities/specialitiesRoutes');
const institutionsRoutes = require('./src/modules/institutions/institutionRoutes');
const actPlacesRoutes = require('./src/modules/ActPlaces/actPlacesRoutes');
const banksRoutes = require('./src/modules/banks/banksRoutes');
const actContractsRoutes = require('./src/modules/actContracts/actContractsRoutes');
const metodoPagoRoutes = require('./src/modules/metodoPago/metodoPagoRoutes');
const settingsRoutes = require('./src/modules/settings/settingsRoutes');
const usersRoutes = require('./src/modules/users/usersRoutes');
const reportsRoutes = require('./src/modules/reports/reportsRoutes');
const backupRoutes = require('./src/modules/backup/backupRoutes');
const ringContractRoutes = require('./src/modules/ringContracts/ringContractRoutes');
const auditRoutes = require('./src/modules/audit/auditRoutes');

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// Ping del cron (cron-job.org) para que Koyeb no duerma la instancia; no toca la BD
app.get('/health', (req, res) => res.send('ok'));

app.use('/auth', authRoutes);
app.use('/clients', clientsRoutes);
app.use('/specialities', specialitiesRoutes);
app.use('/institutions', institutionsRoutes);
app.use('/actPlaces', actPlacesRoutes);
app.use('/banks', banksRoutes);
app.use('/actContracts', actContractsRoutes);
app.use('/metodoPago', metodoPagoRoutes);
app.use('/settings', settingsRoutes);
app.use('/users', usersRoutes);
app.use('/reports', reportsRoutes);
app.use('/backup', backupRoutes);
app.use('/ringContracts', ringContractRoutes);
app.use('/audit', auditRoutes);

//Desarrollo
app.listen(3000, () => {
    console.log('Servidor escuchando en el puerto 3000, localhost:3000');
});

//Produccion
const PORT = process.env.PORT || 8080;
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor escuchando en el puerto ${PORT}`);
});