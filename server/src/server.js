const express = require('express');
const cors = require('cors');
const sessionRoutes = require('./routes/sessions');
const transactionRoutes = require('./routes/transactions');
const customerRoutes = require('./routes/customers');
const authRoutes = require('./routes/auth');
const pdfRoutes = require('./routes/pdfs');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/sessions', sessionRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/pdfs', pdfRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
