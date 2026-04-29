"""
Photo Mosaic Backend API
FastAPI server for uploading images and generating photo mosaics.
"""

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
import aiofiles
import aiofiles.os
from pathlib import Path
import shutil
from typing import List, Optional
import uuid

from processor import create_mosaic, validate_images, get_grid_dimensions

# Configuration
UPLOAD_DIR = Path(__file__).parent / "uploads"
OUTPUT_DIR = Path(__file__).parent / "output"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB per file

# Create FastAPI app
app = FastAPI(
    title="Photo Mosaic API",
    description="API for creating photo mosaics from uploaded images",
    version="1.0.0"
)

# Enable CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify exact origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure directories exist
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "service": "photo-mosaic-api",
        "version": "1.0.0"
    }


@app.post("/upload")
async def upload_images(files: List[UploadFile] = File(...)):
    """
    Upload multiple images for mosaic generation.
    
    Returns a list of file IDs that can be used in the /generate endpoint.
    """
    uploaded_files = []
    
    for file in files:
        # Validate file extension
        file_ext = Path(file.filename).suffix.lower()
        if file_ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid file type: {file.filename}. Allowed: {', '.join(ALLOWED_EXTENSIONS)}"
            )
        
        # Generate unique filename
        file_id = str(uuid.uuid4())[:8]
        safe_filename = f"{file_id}_{file.filename}"
        file_path = UPLOAD_DIR / safe_filename
        
        try:
            # Save file
            async with aiofiles.open(file_path, 'wb') as out_file:
                content = await file.read()
                if len(content) > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=400,
                        detail=f"File {file.filename} exceeds maximum size of 10MB"
                    )
                await out_file.write(content)
            
            uploaded_files.append({
                "id": file_id,
                "filename": file.filename,
                "path": str(file_path),
                "size": len(content)
            })
        except Exception as e:
            # Clean up any partially written files
            if file_path.exists():
                file_path.unlink()
            raise HTTPException(
                status_code=500,
                detail=f"Failed to upload {file.filename}: {str(e)}"
            )
    
    return {
        "message": f"Successfully uploaded {len(uploaded_files)} file(s)",
        "files": uploaded_files,
        "count": len(uploaded_files)
    }


@app.post("/generate")
async def generate_mosaic(
    file_ids: str = Form(...),
    output_size: int = Form(1200),
    manual_crop: bool = Form(False),
    spacing: int = Form(0),
    rounded_corners: bool = Form(False),
    corner_radius: int = Form(24)
):
    """
    Generate a photo mosaic from uploaded images.
    
    Args:
        file_ids: Comma-separated list of file IDs from /upload
        output_size: Desired output size (800, 1200, 1600, 2000, 3000)
        manual_crop: Whether to use manual (center) crop mode
        spacing: White space between images in pixels (0-200)
        rounded_corners: Whether to use rounded corners
        corner_radius: Radius of rounded corners in pixels (0-50)
        
    Returns:
        Download URL and metadata for the generated mosaic
    """
    # Parse file IDs
    ids = [id.strip() for id in file_ids.split(",") if id.strip()]
    
    if not ids:
        raise HTTPException(status_code=400, detail="No file IDs provided")
    
    if len(ids) > 16:
        raise HTTPException(status_code=400, detail="Maximum 16 images allowed")
    
    # Find uploaded files
    image_paths = []
    for file_id in ids:
        # Search for file with this ID
        matching_files = list(UPLOAD_DIR.glob(f"{file_id}_*"))
        if not matching_files:
            raise HTTPException(
                status_code=404,
                detail=f"File not found: {file_id}"
            )
        image_paths.append(str(matching_files[0]))
    
    # Validate images
    is_valid, error_msg = validate_images(image_paths)
    if not is_valid:
        raise HTTPException(status_code=400, detail=error_msg)
    
    # Determine grid dimensions
    rows, cols = get_grid_dimensions(len(image_paths))
    
    try:
        # Generate mosaic
        output_path, mosaic_id = create_mosaic(
            image_paths=image_paths,
            output_size=output_size,
            manual_crop=manual_crop,
            spacing=spacing,
            rounded_corners=rounded_corners,
            corner_radius=corner_radius,
            output_dir=str(OUTPUT_DIR)
        )
        
        return {
            "success": True,
            "mosaic_id": mosaic_id,
            "output_path": output_path,
            "download_url": f"/download/{mosaic_id}",
            "grid": f"{rows}x{cols}",
            "image_count": len(image_paths),
            "output_size": output_size,
            "manual_crop": manual_crop,
            "spacing": spacing,
            "rounded_corners": rounded_corners
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate mosaic: {str(e)}"
        )


@app.get("/download/{mosaic_id}")
async def download_mosaic(mosaic_id: str):
    """
    Download a generated mosaic.
    
    Args:
        mosaic_id: The ID of the mosaic to download
        
    Returns:
        The mosaic file as a download
    """
    # Find the mosaic file
    matching_files = list(OUTPUT_DIR.glob(f"mosaic_{mosaic_id}_*.jpg"))
    
    if not matching_files:
        raise HTTPException(
            status_code=404,
            detail=f"Mosaic not found: {mosaic_id}"
        )
    
    file_path = matching_files[0]
    
    return FileResponse(
        path=str(file_path),
        filename=file_path.name,
        media_type="image/jpeg",
        headers={
            "Content-Disposition": f"attachment; filename={file_path.name}"
        }
    )


@app.get("/mosaics")
async def list_mosaics():
    """List all generated mosaics."""
    mosaics = []
    for file_path in OUTPUT_DIR.glob("mosaic_*.jpg"):
        mosaics.append({
            "id": file_path.stem.split("_")[1],  # Extract ID from filename
            "filename": file_path.name,
            "size": file_path.stat().st_size,
            "created": file_path.stat().st_mtime
        })
    
    return {"mosaics": mosaics, "count": len(mosaics)}


@app.delete("/cleanup")
async def cleanup_files():
    """Clean up uploaded and generated files."""
    deleted = {
        "uploads": 0,
        "outputs": 0
    }
    
    # Clean uploads
    for file_path in UPLOAD_DIR.glob("*"):
        try:
            file_path.unlink()
            deleted["uploads"] += 1
        except Exception:
            pass
    
    # Clean outputs
    for file_path in OUTPUT_DIR.glob("*"):
        try:
            file_path.unlink()
            deleted["outputs"] += 1
        except Exception:
            pass
    
    return {
        "message": "Cleanup complete",
        "deleted": deleted
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8766)
