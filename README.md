# Photo Mosaic Creator

A modern web application for creating beautiful photo mosaics from multiple images. Built with FastAPI (Python) backend and React + Vite frontend.

![Photo Mosaic](https://img.shields.io/badge/Photo-Mosaic-blue)
![Python](https://img.shields.io/badge/Python-3.8+-green)
![React](https://img.shields.io/badge/React-18-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-green)

**Demo:** [https://compilatie.hodc.nl/](https://compilatie.hodc.nl/)

## Features

- 🖼️ **Drag & Drop Upload** - Easy image upload with drag and drop support
- 📐 **Flexible Grid Sizes** - Support for 2x2, 3x3, 4x4 grids (4, 9, or 16 images)
- 📏 **Multiple Output Sizes** - Choose from 800, 1200, 1600, 2000, or 3000 pixels
- ✂️ **Smart Cropping** - Auto-crop to center with 1:1 aspect ratio, or manual crop mode
- 🎨 **Live Preview** - See your images before generating the mosaic
- 📱 **Responsive Design** - Works perfectly on desktop, tablet, and mobile
- ⚡ **Fast Processing** - Optimized image processing with Pillow and NumPy

## Project Structure

```
photo-mosaic/
├── backend/
│   ├── main.py           # FastAPI server with REST endpoints
│   ├── processor.py      # Image processing logic
│   ├── requirements.txt  # Python dependencies
│   ├── uploads/          # Temporary upload storage
│   └── output/           # Generated mosaics
├── frontend/
│   ├── src/
│   │   ├── App.jsx       # Main React component
│   │   ├── main.jsx      # React entry point
│   │   └── index.css     # TailwindCSS styles
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── postcss.config.js
├── start.sh              # Startup script
└── README.md
```

## Quick Start

### Prerequisites

- Python 3.8 or higher
- Node.js 18 or higher
- npm or yarn

### Installation

1. **Clone or navigate to the project directory:**
   ```bash
   git clone git@github.com:theijssenp/photo-mosaic.git
   cd photo-mosaic
   ```

2. **Install backend dependencies:**
   ```bash
   cd backend
   pip install -r requirements.txt
   cd ..
   ```

3. **Install frontend dependencies:**
   ```bash
   cd frontend
   npm install
   cd ..
   ```

### Running the Application

**Option 1: Use the startup script (recommended)**
```bash
./start.sh
```

**Option 2: Run manually**

Terminal 1 - Backend:
```bash
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8766
```

Terminal 2 - Frontend:
```bash
cd frontend
npm run dev
```

### Access the Application

- **Frontend:** http://localhost:8767
- **Backend API:** http://localhost:8766
- **API Docs:** http://localhost:8766/docs

## API Endpoints

### Health Check
```http
GET /health
```
Returns service status.

### Upload Images
```http
POST /upload
Content-Type: multipart/form-data

Files: multiple image files
```
Returns file IDs for use in generation.

### Generate Mosaic
```http
POST /generate
Content-Type: application/x-www-form-urlencoded

file_ids: comma-separated list of file IDs
output_size: 800|1200|1600|2000|3000 (default: 1200)
manual_crop: true|false (default: false)
```
Returns mosaic ID and download URL.

### Download Mosaic
```http
GET /download/{mosaic_id}
```
Downloads the generated mosaic as JPEG.

### List Mosaics
```http
GET /mosaics
```
Returns list of all generated mosaics.

### Cleanup Files
```http
DELETE /cleanup
```
Removes all uploaded and generated files.

## Configuration

### Backend Configuration

Edit `backend/main.py` to modify:
- `UPLOAD_DIR`: Directory for uploaded files
- `OUTPUT_DIR`: Directory for generated mosaics
- `ALLOWED_EXTENSIONS`: Supported image formats
- `MAX_FILE_SIZE`: Maximum file size per image (default: 10MB)

### Frontend Configuration

Edit `frontend/vite.config.js` to modify:
- Server port (default: 8767)
- Proxy settings for API calls

### Port Configuration

- **Backend:** Port 8766
- **Frontend:** Port 8767

Change these in `backend/main.py` and `frontend/vite.config.js` respectively.

## Usage Guide

1. **Upload Images:**
   - Drag and drop images onto the upload zone, or click to browse
   - Maximum 16 images supported
   - Supported formats: JPG, PNG, GIF, WebP

2. **Configure Settings:**
   - **Grid Size:** Choose 2x2, 3x3, 4x4, or Auto
   - **Output Size:** Select desired resolution (800-3000px)
   - **Crop Mode:** Toggle between auto and manual (center) crop

3. **Generate Mosaic:**
   - Click "Generate Mosaic" button
   - Wait for processing to complete

4. **Download:**
   - Preview your mosaic
   - Click "Download Mosaic" to save

## Technical Details

### Image Processing

The backend uses Pillow for image manipulation:
- Automatic format conversion (RGBA, P, LA → RGB)
- Center cropping to 1:1 aspect ratio
- High-quality resizing with LANCZOS resampling
- JPEG output with 95% quality optimization

### Grid Logic

- 1-4 images → 2x2 grid
- 5-9 images → 3x3 grid
- 10-16 images → 4x4 grid

### File Management

- Uploaded files stored in `backend/uploads/`
- Generated mosaics stored in `backend/output/`
- Files are named with UUID prefixes for uniqueness
- Cleanup endpoint available for maintenance

## Troubleshooting

### Backend won't start
```bash
# Check Python version
python --version  # Should be 3.8+

# Reinstall dependencies
cd backend
pip install -r requirements.txt
```

### Frontend won't start
```bash
# Check Node version
node --version  # Should be 18+

# Reinstall dependencies
cd frontend
rm -rf node_modules package-lock.json
npm install
```

### CORS errors
- Ensure backend CORS settings allow your frontend origin
- Check proxy configuration in `vite.config.js`

### Image processing errors
- Verify images are valid and not corrupted
- Check file size (max 10MB per image)
- Ensure supported formats (JPG, PNG, GIF, WebP)

## Development

### Backend Development
```bash
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8766
```

### Frontend Development
```bash
cd frontend
npm run dev
```

### Build for Production
```bash
cd frontend
npm run build
```

## License

MIT License - Feel free to use and modify as needed.

## Author

Built with ❤️ using FastAPI and React

---

**Enjoy creating beautiful photo mosaics!** 🎨📸
