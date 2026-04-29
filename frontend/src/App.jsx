import { useState, useCallback, useRef, useEffect } from 'react'

const API_BASE = ''
const GRID_OPTIONS = [
  { label: '2x2 (4 images)', value: 4 },
  { label: '3x3 (9 images)', value: 9 },
  { label: '4x4 (16 images)', value: 16 },
  { label: 'Auto', value: 'auto' }
]
const SIZE_OPTIONS = [
  { label: '800px', value: 800 },
  { label: '1200px', value: 1200 },
  { label: '1600px', value: 1600 },
  { label: '2000px', value: 2000 },
  { label: '3000px', value: 3000 }
]
const SPACING_OPTIONS = [
  { min: 0, max: 200, step: 1, default: 0 }
]

function App() {
  const [images, setImages] = useState([])
  const [fileIds, setFileIds] = useState([])
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [gridSize, setGridSize] = useState('auto')
  const [outputSize, setOutputSize] = useState(1200)
  const [manualCrop, setManualCrop] = useState(false)
  const [spacing, setSpacing] = useState(0)
  const [roundedCorners, setRoundedCorners] = useState(false)
  const [cornerRadius, setCornerRadius] = useState(24)
  const [mosaicUrl, setMosaicUrl] = useState(null)
  const [mosaicInfo, setMosaicInfo] = useState(null)
  const [error, setError] = useState(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [darkMode, setDarkMode] = useState(() => {
    // Check localStorage first
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('darkMode')
      if (saved !== null) {
        return saved === 'true'
      }
      // Fall back to system preference
      return window.matchMedia('(prefers-color-scheme: dark)').matches
    }
    return false
  })
  const fileInputRef = useRef(null)

  // Toggle dark mode
  const toggleDarkMode = () => {
    setDarkMode(!darkMode)
  }

  // Apply dark mode class to document and save to localStorage when darkMode changes
  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (darkMode) {
        document.documentElement.classList.add('dark')
      } else {
        document.documentElement.classList.remove('dark')
      }
    }
    // Save preference to localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('darkMode', darkMode.toString())
    }
  }, [darkMode])

  const handleDragOver = useCallback((e) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    setIsDragging(false)
    const files = Array.from(e.dataTransfer.files).filter(file =>
      file.type.startsWith('image/')
    )
    if (files.length > 0) {
      handleFiles(files)
    }
  }, [])

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files).filter(file =>
      file.type.startsWith('image/')
    )
    if (files.length > 0) {
      handleFiles(files)
    }
  }

  const handleFiles = async (files) => {
    setError(null)
    
    // Limit to 16 images
    const filesToProcess = files.slice(0, 16)
    
    // Create previews
    const previews = filesToProcess.map(file => ({
      file,
      preview: URL.createObjectURL(file),
      name: file.name
    }))
    
    setImages(prev => [...prev, ...previews])
    
    // Upload files
    await uploadFiles(filesToProcess)
  }

  const uploadFiles = async (files) => {
    setIsUploading(true)
    setUploadProgress(0)
    
    try {
      const formData = new FormData()
      files.forEach(file => {
        formData.append('files', file)
      })

      const response = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        body: formData
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.detail || 'Upload failed')
      }

      const data = await response.json()
      setFileIds(prev => [...prev, ...data.files.map(f => f.id)])
      setUploadProgress(100)
    } catch (err) {
      setError(`Upload failed: ${err.message}`)
    } finally {
      setIsUploading(false)
      setTimeout(() => setUploadProgress(0), 1000)
    }
  }

  const removeImage = (index) => {
    const newImages = images.filter((_, i) => i !== index)
    const newFileIds = fileIds.filter((_, i) => i !== index)
    setImages(newImages)
    setFileIds(newFileIds)
    setMosaicUrl(null)
    setMosaicInfo(null)
  }

  const clearAll = () => {
    setImages([])
    setFileIds([])
    setMosaicUrl(null)
    setMosaicInfo(null)
    setError(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const generateMosaic = async () => {
    if (fileIds.length === 0) {
      setError('Please upload images first')
      return
    }

    setIsGenerating(true)
    setError(null)

    try {
      const formData = new FormData()
      formData.append('file_ids', fileIds.join(','))
      formData.append('output_size', outputSize)
      formData.append('manual_crop', manualCrop)
      formData.append('spacing', spacing)
      formData.append('rounded_corners', roundedCorners)
      formData.append('corner_radius', cornerRadius)

      const response = await fetch(`${API_BASE}/generate`, {
        method: 'POST',
        body: formData
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.detail || 'Generation failed')
      }

      const data = await response.json()
      setMosaicUrl(`${API_BASE}${data.download_url}`)
      setMosaicInfo(data)
    } catch (err) {
      setError(`Generation failed: ${err.message}`)
    } finally {
      setIsGenerating(false)
    }
  }

  const downloadMosaic = async () => {
    if (!mosaicUrl) return

    try {
      const response = await fetch(mosaicUrl)
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `mosaic-${Date.now()}.jpg`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(`Download failed: ${err.message}`)
    }
  }

  const getGridClass = (count) => {
    if (gridSize !== 'auto') {
      const gridDim = Math.sqrt(gridSize)
      return `grid-cols-${gridDim}`
    }
    if (count <= 4) return 'grid-cols-2'
    if (count <= 9) return 'grid-cols-3'
    return 'grid-cols-4'
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white text-center">
                🖼️ Photo Mosaic Creator
              </h1>
              <p className="mt-2 text-center text-gray-600 dark:text-gray-300">
                Combine multiple images into a beautiful mosaic grid
              </p>
            </div>
            <button
              onClick={toggleDarkMode}
              className="p-3 rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? (
                <span className="text-2xl">☀️</span>
              ) : (
                <span className="text-2xl">🌙</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {/* Upload Zone */}
        <div
          className={`drop-zone relative border-2 border-dashed rounded-lg p-12 text-center cursor-pointer bg-white dark:bg-gray-800 hover:border-blue-400 ${
            isDragging ? 'drag-over border-blue-500 bg-blue-50 dark:bg-blue-900' : 'border-gray-300 dark:border-gray-600'
          }`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={handleFileSelect}
          />
          
          <div className="space-y-4">
            <div className="text-6xl">📁</div>
            <div>
              <p className="text-lg font-medium text-gray-900 dark:text-white">
                {isDragging ? 'Drop images here' : 'Drag & drop images here'}
              </p>
              <p className="mt-1 text-gray-500 dark:text-gray-400">
                or click to browse (max 16 images)
              </p>
            </div>
            <p className="text-sm text-gray-400 dark:text-gray-500">
              Supports: JPG, PNG, GIF, WebP
            </p>
          </div>

          {isUploading && (
            <div className="absolute inset-0 bg-white dark:bg-gray-800 bg-opacity-90 flex items-center justify-center rounded-lg">
              <div className="text-center">
                <div className="spinner w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
                <p className="mt-4 text-gray-600 dark:text-gray-300">Uploading...</p>
                {uploadProgress > 0 && (
                  <div className="mt-2 w-48 bg-gray-200 dark:bg-gray-700 rounded-full h-2 mx-auto">
                    <div
                      className="bg-blue-500 h-2 rounded-full transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    ></div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Controls */}
        {images.length > 0 && (
          <div className="mt-8 bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 fade-in">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                📊 Uploaded Images ({images.length})
              </h2>
              <button
                onClick={clearAll}
                className="px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900 rounded-md transition-colors"
              >
                Clear All
              </button>
            </div>

            {/* Image Grid Preview */}
            <div className={`grid ${getGridClass(images.length)} gap-4 mb-6`}>
              {images.map((img, index) => (
                <div 
                  key={index} 
                  className={`relative group image-preview aspect-square overflow-hidden bg-gray-100 dark:bg-gray-700 ${
                    roundedCorners ? 'rounded-lg' : 'rounded-none'
                  }`}
                  style={{
                    borderRadius: roundedCorners ? `${cornerRadius}px` : '0px'
                  }}
                >
                  <img
                    src={img.preview}
                    alt={img.name}
                    className="w-full h-full object-cover"
                    style={{
                      borderRadius: roundedCorners ? `${cornerRadius}px` : '0px'
                    }}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      removeImage(index)
                    }}
                    className="absolute top-2 right-2 bg-red-500 text-white rounded-full w-8 h-8 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
                  >
                    ✕
                  </button>
                  <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs p-2 truncate">
                    {img.name}
                  </div>
                </div>
              ))}
            </div>

            {/* Settings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              {/* Grid Size */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Grid Size
                </label>
                <select
                  value={gridSize}
                  onChange={(e) => setGridSize(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                >
                  {GRID_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Output Size */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Output Size
                </label>
                <select
                  value={outputSize}
                  onChange={(e) => setOutputSize(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                >
                  {SIZE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Spacing Slider */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  White Spacing: {spacing}px
                </label>
                <input
                  type="range"
                  min={SPACING_OPTIONS[0].min}
                  max={SPACING_OPTIONS[0].max}
                  step={SPACING_OPTIONS[0].step}
                  value={spacing}
                  onChange={(e) => setSpacing(Number(e.target.value))}
                  className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <div className="flex justify-between mt-1 text-xs text-gray-500 dark:text-gray-400">
                  <span>0px</span>
                  <span>{SPACING_OPTIONS[0].max}px</span>
                </div>
              </div>

              {/* Auto Crop Toggle */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Crop Mode
                </label>
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="manualCrop"
                    checked={manualCrop}
                    onChange={(e) => setManualCrop(e.target.checked)}
                    className="w-4 h-4 text-blue-600 border-gray-300 dark:border-gray-600 rounded focus:ring-blue-500"
                  />
                  <label htmlFor="manualCrop" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                    Manual (center) crop
                  </label>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {manualCrop ? 'Center crop from all images' : 'Auto-detect best crop'}
                </p>
              </div>

              {/* Rounded Corners Toggle */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Corner Style
                </label>
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="roundedCorners"
                    checked={roundedCorners}
                    onChange={(e) => setRoundedCorners(e.target.checked)}
                    className="w-4 h-4 text-blue-600 border-gray-300 dark:border-gray-600 rounded focus:ring-blue-500"
                  />
                  <label htmlFor="roundedCorners" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                    Rounded corners
                  </label>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {roundedCorners ? 'Rounded corners on images' : 'Square corners'}
                </p>
              </div>

              {/* Corner Radius Slider */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Corner Radius: {cornerRadius}px
                </label>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="1"
                  value={cornerRadius}
                  onChange={(e) => setCornerRadius(Number(e.target.value))}
                  disabled={!roundedCorners}
                  className={`w-full h-2 rounded-lg appearance-none cursor-pointer accent-blue-600 ${
                    roundedCorners ? 'bg-gray-200 dark:bg-gray-700' : 'bg-gray-100 dark:bg-gray-800 cursor-not-allowed'
                  }`}
                />
                <div className="flex justify-between mt-1 text-xs text-gray-500 dark:text-gray-400">
                  <span>0px</span>
                  <span>50px</span>
                </div>
                {!roundedCorners && (
                  <p className="mt-1 text-xs text-orange-500">
                    Enable rounded corners first
                  </p>
                )}
              </div>
            </div>

            {/* Generate Button */}
            <button
              onClick={generateMosaic}
              disabled={isGenerating || fileIds.length === 0}
              className={`w-full py-3 px-4 rounded-md font-medium text-white transition-colors ${
                isGenerating
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {isGenerating ? (
                <span className="flex items-center justify-center">
                  <span className="spinner w-5 h-5 border-2 border-white border-t-transparent rounded-full mr-2"></span>
                  Generating Mosaic...
                </span>
              ) : (
                `Generate Mosaic (${fileIds.length} images)`
              )}
            </button>
          </div>
        )}

        {/* Result */}
        {mosaicUrl && mosaicInfo && (
          <div className="mt-8 bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 fade-in">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
              ✅ Mosaic Generated Successfully!
            </h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <img
                  src={mosaicUrl}
                  alt="Generated mosaic"
                  className="w-full rounded-lg shadow-lg"
                />
              </div>
              <div className="space-y-4">
                <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                  <h3 className="font-medium text-gray-900 dark:text-white mb-2">Details</h3>
                  <dl className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-gray-600 dark:text-gray-400">Grid:</dt>
                      <dd className="font-medium text-gray-900 dark:text-white">{mosaicInfo.grid}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-600 dark:text-gray-400">Output Size:</dt>
                      <dd className="font-medium text-gray-900 dark:text-white">{mosaicInfo.output_size}px</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-600 dark:text-gray-400">Images:</dt>
                      <dd className="font-medium text-gray-900 dark:text-white">{mosaicInfo.image_count}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-600 dark:text-gray-400">Crop Mode:</dt>
                      <dd className="font-medium text-gray-900 dark:text-white">
                        {mosaicInfo.manual_crop ? 'Manual (center)' : 'Auto'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-600 dark:text-gray-400">Spacing:</dt>
                      <dd className="font-medium text-gray-900 dark:text-white">{mosaicInfo.spacing}px</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-600 dark:text-gray-400">Corner Radius:</dt>
                      <dd className="font-medium text-gray-900 dark:text-white">{mosaicInfo.corner_radius}px</dd>
                    </div>
                  </dl>
                </div>

                <button
                  onClick={downloadMosaic}
                  className="w-full py-3 px-4 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium transition-colors flex items-center justify-center"
                >
                  📥 Download Mosaic
                </button>

                <button
                  onClick={() => {
                    setMosaicUrl(null)
                    setMosaicInfo(null)
                  }}
                  className="w-full py-2 px-4 text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
                >
                  Generate Another
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mt-8 bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-800 rounded-lg p-4 fade-in">
            <div className="flex items-center">
              <span className="text-red-600 dark:text-red-400 text-xl mr-2">⚠️</span>
              <p className="text-red-800 dark:text-red-200">{error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="mt-2 text-sm text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 underline"
            >
              Dismiss
            </button>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-12 py-6 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 text-center text-gray-500 dark:text-gray-400 text-sm">
          Photo Mosaic Creator • Built with FastAPI + React
        </div>
      </footer>
    </div>
  )
}

export default App
