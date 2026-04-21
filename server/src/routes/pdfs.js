const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const fileId = uuidv4();
    cb(null, `${fileId}.pdf`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'), false);
    }
  },
});

// POST /api/pdfs/upload - Upload a PDF file and get a download URL
router.post('/upload', upload.single('pdf'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file provided' });
  }

  const fileName = req.file.filename;
  const downloadUrl = `/api/pdfs/download/${fileName}`;

  // Schedule deletion after 1 hour (3600000 ms)
  const fileFullPath = req.file.path;
  setTimeout(() => {
    fs.unlink(fileFullPath, (err) => {
      if (err && err.code !== 'ENOENT') {
        console.error(`Failed to delete temporary PDF: ${err.message}`);
      }
    });
  }, 3600000);

  res.json({ downloadUrl, fileName });
});

// GET /api/pdfs/download/:filename - Download a stored PDF
router.get('/download/:filename', (req, res) => {
  const filename = req.params.filename;

  // Validate filename to prevent path traversal attacks
  if (!filename.match(/^[a-f0-9-]+\.pdf$/i)) {
    return res.status(400).json({ error: 'Invalid filename' });
  }

  const filePath = path.join(uploadsDir, filename);

  // Check if file exists
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.download(filePath, `report.pdf`, (err) => {
    if (err) {
      console.error(`Error downloading file: ${err.message}`);
    }
  });
});

module.exports = router;
