// Generate threshold table: for threshold N, first N% of values become 0, rest become 1
// This creates the "cutoff" effect - lower values get hidden, higher values stay visible
function generateThresholdTable() {
  const table = {};
  for (let i = 0; i <= 100; i++) {
    if (i === 0) {
      table[0] = '1'; // 0% threshold = show everything
    } else if (i === 100) {
      table[100] = '0'; // 100% threshold = hide everything
    } else {
      // Create array with i zeros followed by (100-i) ones
      const zeros = Array(i).fill('0');
      const ones = Array(100 - i).fill('1');
      table[i] = [...zeros, ...ones].join(' ');
    }
  }
  return table;
}

const table = generateThresholdTable();

function handleDOMContentLoaded() {
  // Get all the DOM elements we need
  const transferFuncs = Array.from(
    document.getElementsByClassName('transfer-func')
  );
  const textElements = Array.from(
    document.getElementsByClassName('text-content')
  );
  const textInput = document.getElementById('text-input');
  const sizeSlider = document.getElementById('size-slider');
  const sizeLabel = document.getElementById('size-label');
  const blurSlider = document.getElementById('blur-slider');
  const thresholdSlider = document.getElementById('threshold-slider');
  const blurLabel = document.getElementById('blur-label');
  const thresholdLabel = document.getElementById('threshold-label');
  const fullscreenToggle = document.getElementById('fullscreen-toggle');
  const radiusSlider = document.getElementById('radius-slider');
  const radiusLabel = document.getElementById('radius-label');
  const cursorRevealElements = Array.from(
    document.getElementsByClassName('cursor-reveal')
  );
  const gooeyContainers = Array.from(
    document.getElementsByClassName('gooey-container')
  );

  // Set initial values
  // Text: set the text content of all display elements
  textElements.forEach((el) => {
    el.textContent = textInput.value;
  });

  // Size: set the CSS variable for font-size
  document.documentElement.style.setProperty(
    '--font-size',
    `${sizeSlider.value}px`
  );
  sizeLabel.textContent = `${sizeSlider.value}px`;

  // Blur: set the CSS variable
  document.documentElement.style.setProperty(
    '--blur',
    `${blurSlider.value}px`
  );
  blurLabel.textContent = `${blurSlider.value}px`;

  // Threshold: set the SVG filter values
  transferFuncs.forEach((func) =>
    func.setAttribute('tableValues', table[thresholdSlider.value])
  );
  thresholdLabel.textContent = thresholdSlider.value;

  // Reveal Radius: set the CSS variable for cursor reveal circle size
  cursorRevealElements.forEach((el) => {
    el.style.setProperty('--reveal-radius', `${radiusSlider.value}px`);
  });
  radiusLabel.textContent = `${radiusSlider.value}px`;

  // Event listeners for live updates

  // Text input: update all display elements when typing
  textInput.addEventListener('input', () => {
    textElements.forEach((el) => {
      el.textContent = textInput.value;
    });
  });

  // Size slider: update font-size CSS variable
  sizeSlider.addEventListener('input', () => {
    sizeLabel.textContent = `${sizeSlider.value}px`;
    document.documentElement.style.setProperty(
      '--font-size',
      `${sizeSlider.value}px`
    );
  });

  // Blur slider: update blur CSS variable
  blurSlider.addEventListener('input', () => {
    blurLabel.textContent = `${blurSlider.value}px`;
    document.documentElement.style.setProperty(
      '--blur',
      `${blurSlider.value}px`
    );
  });

  // Threshold slider: update SVG filter table values
  thresholdSlider.addEventListener('input', () => {
    thresholdLabel.textContent = thresholdSlider.value;
    transferFuncs.forEach((func) => {
      func.setAttribute('tableValues', table[thresholdSlider.value]);
    });
  });

  // Fullscreen toggle: show only gooey effect on whole page
  fullscreenToggle.addEventListener('change', () => {
    if (fullscreenToggle.checked) {
      document.body.classList.add('fullscreen-mode');
    } else {
      document.body.classList.remove('fullscreen-mode');
    }
  });

  // Radius slider: update the reveal circle size
  radiusSlider.addEventListener('input', () => {
    radiusLabel.textContent = `${radiusSlider.value}px`;
    cursorRevealElements.forEach((el) => {
      el.style.setProperty('--reveal-radius', `${radiusSlider.value}px`);
    });
  });

  // Font selection: update font-family CSS variable
  const fontInputs = document.getElementsByName('font');
  fontInputs.forEach((input) => {
    input.addEventListener('change', (e) => {
      const font = e.target.value === 'Gramercy' ? "'Gramercy', serif" : "'Helvetica', system-ui, sans-serif";
      document.documentElement.style.setProperty('--font-family', font);
    });
  });

  // Cursor tracking: update the mask position to follow the mouse
  // This creates the "spotlight" effect where blur is 0 around cursor
  gooeyContainers.forEach((container) => {
    const revealLayer = container.querySelector('.cursor-reveal');

    container.addEventListener('mousemove', (e) => {
      // Get cursor position relative to the container
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Update CSS variables that control the mask position
      revealLayer.style.setProperty('--cursor-x', `${x}px`);
      revealLayer.style.setProperty('--cursor-y', `${y}px`);
    });
  });
  // Image Upload Logic
  const imageUpload = document.getElementById('image-upload');
  const imageSizeSlider = document.getElementById('image-size-slider');
  const imageSizeLabel = document.getElementById('image-size-label');
  const imageDisplaySection = document.querySelector('.image-display');
  const imageContentElements = Array.from(document.querySelectorAll('img.image-content'));

  // Image Upload: read file and update src
  imageUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const imgSrc = e.target.result;
        imageContentElements.forEach(img => {
          img.src = imgSrc;
        });
        imageDisplaySection.style.display = 'grid';
      };
      reader.readAsDataURL(file);
    }
  });

  // Image Size Slider
  imageSizeSlider.addEventListener('input', () => {
    const size = imageSizeSlider.value;
    imageSizeLabel.textContent = `${size}px`;
    document.documentElement.style.setProperty('--image-size', `${size}px`);
  });
  // Initialize label
  imageSizeLabel.textContent = `${imageSizeSlider.value}px`;
  document.documentElement.style.setProperty('--image-size', `${imageSizeSlider.value}px`);

  // Cursor tracking for image container
  // Note: gooeyContainers already includes the image gooey-container, 
  // so the existing loop handles it!
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', handleDOMContentLoaded);
} else {
  handleDOMContentLoaded();
}