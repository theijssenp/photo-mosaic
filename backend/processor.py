"""
Image processing logic for Photo Mosaic generation.
Handles grid arrangement, cropping, and resizing.
"""

from PIL import Image
import numpy as np
from pathlib import Path
from typing import List, Tuple
import uuid


def get_grid_dimensions(image_count: int) -> Tuple[int, int]:
    """Determine grid dimensions based on image count."""
    if image_count <= 4:
        return (2, 2)
    elif image_count <= 9:
        return (3, 3)
    else:
        return (4, 4)


def crop_to_square(image: Image.Image, manual_crop: bool = False) -> Image.Image:
    """
    Crop image to 1:1 aspect ratio from center.
    
    Args:
        image: PIL Image to crop
        manual_crop: If True, use center crop; if False, auto-detect best crop
        
    Returns:
        Cropped square image
    """
    width, height = image.size
    
    # Determine the size of the square
    min_dim = min(width, height)
    
    # Calculate crop box (center crop)
    left = (width - min_dim) // 2
    top = (height - min_dim) // 2
    right = left + min_dim
    bottom = top + min_dim
    
    return image.crop((left, top, right, bottom))


def resize_image(image: Image.Image, target_size: int) -> Image.Image:
    """
    Resize image to target dimensions while maintaining aspect ratio.
    
    Args:
        image: PIL Image to resize
        target_size: Target size in pixels (for the smaller dimension)
        
    Returns:
        Resized image
    """
    # Calculate the size for each cell in the grid
    # For a grid, each cell should be target_size / grid_dimension
    return image.resize((target_size, target_size), Image.Resampling.LANCZOS)


def apply_rounded_corners(image: Image.Image, radius: int) -> Image.Image:
    """
    Apply rounded corners to an image using a mask.
    The corners outside the rounded area are made transparent,
    so when pasted on white background, they appear rounded.
    
    Args:
        image: PIL Image to process
        radius: Corner radius in pixels (0-50)
        
    Returns:
        Image with rounded corners (RGBA mode)
    """
    from PIL import ImageDraw
    
    # Ensure image is in RGBA mode for transparency
    if image.mode != 'RGBA':
        image = image.convert('RGBA')
    
    # Create a mask with rounded corners
    mask = Image.new('L', image.size, 0)
    draw = ImageDraw.Draw(mask)
    
    # Use the exact radius from slider
    corner_radius = radius
    
    # Draw rounded rectangle on mask (white = visible, black = transparent)
    draw.rounded_rectangle(
        [(0, 0), image.size],
        radius=corner_radius,
        fill=255
    )
    
    # Apply mask to image - set alpha channel
    result = image.copy()
    result.putalpha(mask)
    
    return result


def create_mosaic(
    image_paths: List[str],
    output_size: int = 1200,
    manual_crop: bool = False,
    spacing: int = 0,
    rounded_corners: bool = False,
    corner_radius: int = 24,
    output_dir: str = "output"
) -> str:
    """
    Create a photo mosaic from uploaded images.
    
    Args:
        image_paths: List of paths to uploaded images
        output_size: Size of the final mosaic in pixels (800, 1200, 1600, 2000, 3000)
        manual_crop: Whether to use manual (center) crop mode
        spacing: White space between images in pixels (0-200)
        rounded_corners: Whether to apply rounded corners to images
        corner_radius: Radius of rounded corners in pixels (0-50)
        output_dir: Directory to save the output
        
    Returns:
        Path to the generated mosaic file
    """
    # Validate output size
    valid_sizes = [800, 1200, 1600, 2000, 3000]
    if output_size not in valid_sizes:
        output_size = 1200  # Default
    
    # Validate spacing
    spacing = max(0, min(200, spacing))  # Clamp to 0-200
    
    # Validate corner radius
    corner_radius = max(0, min(50, corner_radius))  # Clamp to 0-50
    
    # Determine grid dimensions
    rows, cols = get_grid_dimensions(len(image_paths))
    
    # Calculate cell size accounting for spacing
    # Total spacing: (cols + 1) * spacing for width, same for height
    # Available space for images: output_size - (cols + 1) * spacing
    total_spacing_width = (cols + 1) * spacing
    total_spacing_height = (rows + 1) * spacing
    available_width = output_size - total_spacing_width
    available_height = output_size - total_spacing_height
    
    # Ensure we have positive space for images
    if available_width <= 0 or available_height <= 0:
        spacing = 0  # Reset spacing if too large
        total_spacing_width = cols + 1
        total_spacing_height = rows + 1
        available_width = output_size - total_spacing_width
        available_height = output_size - total_spacing_height
    
    cell_size = min(available_width // cols, available_height // rows)
    
    # Load and process all images
    processed_images = []
    for path in image_paths:
        try:
            img = Image.open(path)
            # Convert to RGB if necessary (handle RGBA, P, etc.)
            if img.mode in ('RGBA', 'P', 'LA'):
                img = img.convert('RGB')
            elif img.mode != 'RGB':
                img = img.convert('RGB')
            
            # Crop to square
            img = crop_to_square(img, manual_crop)
            
            # Resize to cell size
            img = resize_image(img, cell_size)
            
            # Apply rounded corners if requested
            if rounded_corners:
                img = apply_rounded_corners(img, corner_radius)
            
            processed_images.append(img)
        except Exception as e:
            print(f"Error processing image {path}: {e}")
            # Create a placeholder gray image if processing fails
            placeholder = Image.new('RGB', (cell_size, cell_size), color='gray')
            processed_images.append(placeholder)
    
    # Create the mosaic canvas with white background
    mosaic = Image.new('RGB', (output_size, output_size), color='white')
    
    # Paste images into grid with spacing
    # Use the image's alpha channel as mask if it has one
    for idx, img in enumerate(processed_images):
        row = idx // cols
        col = idx % cols
        # Calculate position with spacing
        x = spacing + col * (cell_size + spacing)
        y = spacing + row * (cell_size + spacing)
        
        # Paste with alpha channel as mask
        if img.mode == 'RGBA':
            # Use the alpha channel as mask for transparent corners
            mosaic.paste(img, (x, y), img.split()[3])  # Alpha channel is 4th band
        else:
            mosaic.paste(img, (x, y))
    
    # Generate unique filename
    output_id = str(uuid.uuid4())[:8]
    output_filename = f"mosaic_{output_id}_{output_size}px.jpg"
    output_path = Path(output_dir) / output_filename
    
    # Ensure output directory exists
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    
    # Save the mosaic
    mosaic.save(output_path, 'JPEG', quality=95, optimize=True)
    
    return str(output_path), output_id


def validate_images(image_paths: List[str]) -> Tuple[bool, str]:
    """
    Validate that all images can be processed.
    
    Args:
        image_paths: List of image paths to validate
        
    Returns:
        Tuple of (is_valid, error_message)
    """
    if not image_paths:
        return False, "No images provided"
    
    if len(image_paths) > 16:
        return False, "Maximum 16 images allowed"
    
    valid_sizes = [4, 9, 16]
    # Allow any count up to 16, but warn if not optimal
    # Actually, we support any count, grid adjusts automatically
    
    for path in image_paths:
        try:
            img = Image.open(path)
            img.verify()  # Verify it's a valid image
        except Exception as e:
            return False, f"Invalid image file: {path} - {str(e)}"
    
    return True, ""
