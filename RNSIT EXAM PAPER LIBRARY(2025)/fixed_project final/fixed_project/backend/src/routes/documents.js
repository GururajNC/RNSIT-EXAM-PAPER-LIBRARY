import express from 'express';
import path from 'node:path';
import multer from 'multer';
import { Document } from '../models/Document.js';
import { toDocumentResponse } from '../utils/fileHelpers.js';
import { requireAuth } from '../middleware/auth.js';
import { plainBody } from '../middleware/security.js';

const router = express.Router();
router.use(requireAuth);

// The stored type comes from the extension, not from the uploader's request,
// so a web page can't be uploaded and then opened on this site.
const MIME_TYPES = {
  '.pdf': 'application/pdf',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // MongoDB documents can't exceed 16 MB
});

router.get('/', async (_req, res) => {
  try {
    const docs = await Document.find().select('-fileData').sort({ createdAt: -1 });
    res.json(docs.map(toDocumentResponse));
  } catch (error) {
    console.error('Fetch documents error:', error);
    res.status(500).json({ message: 'Failed to fetch documents' });
  }
});

router.post('/check-duplicate', plainBody, async (req, res) => {
  try {
    const { type, department, semester, subjectCode, year, isSupplementary, iaType, module } = req.body;

    const query = { type, department, semester, subjectCode };

    // Add specific fields based on type to ensure accurate checking
    if (year) query.year = year;

    // Handle isSupplementary: false matching logic for legacy docs (where field is missing)
    if (isSupplementary !== undefined) {
      if (isSupplementary === false) {
        query.$or = [{ isSupplementary: false }, { isSupplementary: { $exists: false } }];
      } else {
        query.isSupplementary = true;
      }
    }

    if (iaType) query.iaType = iaType;
    if (module) query.module = module;

    const existing = await Document.exists(query);
    res.json({ exists: !!existing });
  } catch (error) {
    console.error('Check duplicate error:', error);
    res.status(500).json({ message: 'Failed to check duplicates' });
  }
});

router.post('/', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'File is required' });
    }

    const mimeType = MIME_TYPES[path.extname(req.file.originalname).toLowerCase()];
    if (!mimeType) {
      return res.status(400).json({ message: 'Only PDF, PPT and PPTX files are allowed.' });
    }

    const doc = await Document.create({
      uploaderId: req.user.email,
      uploaderName: req.user.name,
      uploadDate: new Date(),
      type: req.body.type,
      department: req.body.department,
      semester: req.body.semester,
      subjectName: req.body.subjectName,
      subjectCode: req.body.subjectCode,
      year: req.body.year,
      iaType: req.body.iaType,
      module: req.body.module,
      fileName: req.file.originalname,
      fileMimeType: mimeType,
      fileSize: req.file.size,
      fileData: req.file.buffer,
      isSupplementary: req.body.isSupplementary === 'true'
    });

    res.status(201).json(toDocumentResponse(doc));
  } catch (error) {
    console.error('Upload document error:', error);
    res.status(500).json({ message: 'Failed to upload document' });
  }
});

router.get('/:id/file', async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ message: 'Document not found' });
    }

    res.setHeader('Content-Type', doc.fileMimeType);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`);
    res.send(doc.fileData);
  } catch (error) {
    console.error('Download document error:', error);
    res.status(500).json({ message: 'Failed to fetch file' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id).select('uploaderId');
    if (!doc) {
      return res.status(404).json({ message: 'Document not found' });
    }
    if (req.user.role !== 'ADMIN' && doc.uploaderId !== req.user.email) {
      return res.status(403).json({ message: 'You can only delete your own uploads.' });
    }
    await doc.deleteOne();
    res.json({ message: 'Document deleted' });
  } catch (error) {
    console.error('Delete document error:', error);
    res.status(500).json({ message: 'Failed to delete document' });
  }
});

export default router;

