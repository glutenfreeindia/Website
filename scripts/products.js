// Products page JavaScript

let currentCategory = "all"
let allProducts = []
let baseUrl = ""

document.addEventListener("DOMContentLoaded", () => {
  // Set base URL properly
  baseUrl = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, "/products.html")

  // Wait for products data to load
  if (window.productsData) {
    initializeProductsPage()
  } else {
    const checkData = setInterval(() => {
      if (window.productsData) {
        initializeProductsPage()
        clearInterval(checkData)
      }
    }, 100)
  }

  // Handle URL routing
  handleURLRouting()

  // Initialize product detail modal
  initializeProductDetailModal()
})

function displayPrice(value = '') {
  const text = value.trim().replace(/\.00$/, '')
  return /^\d+(?:\.\d+)?$/.test(text) ? `₹${text}` : text
}

function packOptions(product) {
  const weights = (product.weight || '').split(',').map(weight => weight.trim())
  if (weights.length < 2) return []
  const prices = (product.price || '').split(',').map(displayPrice)
  if (prices.length !== weights.length && product.price !== 'Price on Query') return []
  return weights.map((weight, index) => ({ weight, price: prices[index] || prices[0] }))
}

function initializeProductDetailModal() {
  const modal = document.getElementById("productDetailModal")
  const closeBtn = document.getElementById("productDetailClose")
  const backdrop = modal?.querySelector(".product-detail-modal-backdrop")
  const productsGrid = document.getElementById("productsGrid")
  let currentImageIndex = 0
  let currentProduct = null
  let savedScrollY = 0

  if (!modal || !productsGrid) return

  // Expose to window for URL routing
  window.openProductModal = function(product, options = {}) {
    openModal(product, options);
  };
  window.closeProductModal = function(options = {}) {
    closeModal(options);
  };

  function openModal(product, options = {}) {
    const { updateUrl = true } = options;

    currentProduct = product
    currentImageIndex = 0

    // Get images array — prefer new `images` array, fallback to legacy fields
    const images = []
    if (product.images && product.images.length > 0) {
      product.images.forEach((src, i) => {
        if (src && src.trim() !== "") {
          images.push({ src, alt: i === 0 ? product.name : `${product.name} - Image ${i + 1}` })
        }
      })
    } else {
      if (product.image && product.image.trim() !== "") {
        images.push({ src: product.image, alt: product.name })
      }
      if (product.ingredientsImage && product.ingredientsImage.trim() !== "") {
        images.push({ src: product.ingredientsImage, alt: `${product.name} - Ingredients` })
      }
      if (product.secondaryImages && product.secondaryImages.length > 0) {
        product.secondaryImages.forEach((src, i) => {
          if (src && src.trim() !== "") {
            images.push({ src, alt: `${product.name} - Additional Image ${i + 1}` })
          }
        })
      }
    }

    // Update modal content - hide elements if empty
    document.getElementById("productDetailName").textContent = product.shortName || product.name || "Product"
    
    // Update tags next to weight
    const existingWeightEl = document.getElementById("productDetailWeight");
    
    // Render tags
    let tagsHtml = '';
    if (product.brand) {
      tagsHtml += `<span class="product-tag brand-tag">${product.brand}</span>`;
    }
    if (product.tags && product.tags.length > 0) {
      product.tags.forEach(t => {
        const lowerT = t.toLowerCase();
        if (lowerT !== 'gluten free') {
          tagsHtml += `<span class="product-tag">${t}</span>`;
        }
      });
    }
    
    const tagsContainer = document.getElementById("productDetailTags");
    if (tagsContainer) {
      tagsContainer.innerHTML = tagsHtml;
    }
    
    const variants = packOptions(product)
    const variantsContainer = document.getElementById("productDetailVariants");
    const priceEl = document.getElementById("productDetailPrice");
    const weightEl = document.getElementById("productDetailWeight");
    const bulletEl = document.getElementById("productDetailBullet");
    const orderBtn = document.getElementById("productDetailOrderBtn");

    let currentPrice = displayPrice(product.price || '')
    let currentWeight = product.weight || "";

    if (variants.length > 0) {
      currentPrice = variants[0].price;
      currentWeight = variants[0].weight;
      if (variantsContainer) {
        variantsContainer.innerHTML = "";
        variants.forEach((v, index) => {
          const btn = document.createElement("button");
          btn.className = "product-variant-btn" + (index === 0 ? " active" : "");
          const displayPrice = v.price;
          if (SHOW_PRODUCT_PRICES) btn.innerHTML = `${v.weight} <span style="opacity: 0.5; font-weight: 400; margin: 0 4px;">/</span> ${displayPrice}`;
          else btn.textContent = v.weight;
          btn.onclick = (e) => {
            e.preventDefault();
            variantsContainer.querySelectorAll(".product-variant-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            if (SHOW_PRODUCT_PRICES) priceEl.textContent = displayPrice;
            weightEl.textContent = v.weight;
            currentWeight = v.weight;
            currentPrice = v.price;
            syncModalCart();
          };
          variantsContainer.appendChild(btn);
        });
        variantsContainer.classList.add("active");
      }
    } else {
      if (variantsContainer) {
        variantsContainer.innerHTML = "";
        variantsContainer.classList.remove("active");
      }
    }

    // Price - hide if empty
    if (SHOW_PRODUCT_PRICES && currentPrice.trim() !== "") {
      priceEl.textContent = currentPrice
      priceEl.style.display = "block"
    } else {
      priceEl.style.display = "none"
    }

    // Weight - hide if empty
    if (currentWeight.trim() !== "") {
      weightEl.textContent = currentWeight
      weightEl.style.display = "block"
    } else {
      weightEl.style.display = "none"
    }
    
    // Bullet point logic
    if (SHOW_PRODUCT_PRICES && currentPrice.trim() !== "" && currentWeight.trim() !== "") {
      if (bulletEl) bulletEl.style.display = "block";
    } else {
      if (bulletEl) bulletEl.style.display = "none";
    }

    // Description - hide if empty
    const descEl = document.getElementById("productDetailDescription")
    const hasDesc = product.description && product.description.trim() !== "";
    if (hasDesc) {
      descEl.textContent = product.description
      descEl.style.display = "block"
    } else {
      descEl.style.display = "none"
    }

    // Ingredients - hide if empty
    const ingrEl = document.getElementById("productDetailIngredients")
    ingrEl.replaceChildren()
    for (const [label, value] of [
      ['Ingredients', product.ingredients || 'Please see the ingredient list on the pack.'],
      ['Allergen information', product.allergenStatement],
      ['Shelf life', product.shelfLife],
    ]) {
      if (!value) continue
      const line = document.createElement('p')
      const title = document.createElement('strong')
      title.textContent = label + ': '
      line.append(title, value)
      ingrEl.append(line)
    }
    const hasIngr = ingrEl.childElementCount > 0
    ingrEl.style.display = hasIngr ? 'block' : 'none'

    // Text Wrapper - hide if both empty
    const textWrapEl = document.querySelector(".product-detail-text-wrap")
    if (textWrapEl) {
      if (hasDesc || hasIngr) {
        textWrapEl.style.display = "flex"
      } else {
        textWrapEl.style.display = "none"
      }
    }

    // Modal Share Button
    const modalShareBtn = document.getElementById("modalShareBtn")
    if (modalShareBtn) {
      modalShareBtn.onclick = (e) => shareProduct(product.slug, e);
    }
    
    // Handle info section and separator line (for mobile)
    const infoSection = document.getElementById("productDetailInfo")
    const contentDiv = document.querySelector(".product-detail-content")
    const hasPrice = SHOW_PRODUCT_PRICES && product.price && product.price.trim() !== ""
    const hasWeight = product.weight && product.weight.trim() !== ""
    const hasInfo = hasPrice || hasWeight
    
    if (contentDiv) {
      if (hasInfo) {
        contentDiv.classList.remove("has-empty-info")
        if (infoSection) infoSection.classList.remove("empty-info")
      } else {
        contentDiv.classList.add("has-empty-info")
        if (infoSection) infoSection.classList.add("empty-info")
      }
    }

    const addButton = document.getElementById('modalAddToCartBtn')
    const stepper = document.getElementById('modalQtyStepper')
    const quantity = document.getElementById('modalQtyVal')

    function selectedItem() {
      return window.GFICart.getCart().find(item =>
        item.slug === product.slug && item.weight === currentWeight)
    }

    function syncModalCart() {
      const qty = selectedItem()?.qty || 0
      addButton.hidden = qty > 0
      stepper.classList.toggle('active', qty > 0)
      quantity.textContent = qty
      const weight = currentWeight ? ` (${currentWeight})` : ''
      const message = `Hello! I would like to order ${product.name}${weight} × ${qty || 1}.`
      orderBtn.href = `https://wa.me/919871124465?text=${encodeURIComponent(message)}`
    }

    function changeQuantity(delta) {
      const item = selectedItem()
      if (item) window.GFICart.updateQty(item.key, item.qty + delta)
      else if (delta > 0) window.GFICart.addToCart(product, delta, currentWeight, currentPrice)
      syncModalCart()
      syncGridCard(document.querySelector(`[data-product-slug="${CSS.escape(product.slug)}"]`))
    }

    addButton.onclick = () => changeQuantity(1)
    document.getElementById('modalQtyPlus').onclick = () => changeQuantity(1)
    document.getElementById('modalQtyMinus').onclick = () => changeQuantity(-1)
    syncModalCart()

    // Update carousel - only show if we have images and more than one image
    updateCarousel(images)

    // Show modal
    modal.classList.add("active")
    modal.setAttribute("aria-hidden", "false")
    savedScrollY = window.scrollY
    document.body.style.top = `-${savedScrollY}px`
    document.body.classList.add("modal-open")
    
    if (updateUrl) {
      const newUrl = new URL(window.location)
      newUrl.searchParams.set("product", product.slug)
      window.history.pushState({ modalOpen: true }, "", newUrl)
    }
  }

  function closeModal(options = {}) {
    const { updateUrl = true } = options;
    modal.classList.remove("active")
    modal.setAttribute("aria-hidden", "true")
    document.body.classList.remove("modal-open")
    document.body.style.top = ""
    window.scrollTo(0, savedScrollY)
    currentProduct = null
    currentImageIndex = 0
    
    if (updateUrl) {
      const newUrl = new URL(window.location)
      newUrl.searchParams.delete("product")
      window.history.pushState({}, "", newUrl)
    }
  }

  function updateCarousel(images) {
    const carouselContainer = document.querySelector(".product-detail-image-carousel")
    const carouselImages = document.getElementById("carouselImages")
    const carouselIndicators = document.getElementById("carouselIndicators")
    const carouselThumbnails = document.getElementById("carouselThumbnails")

    if (!carouselImages || !carouselIndicators || !carouselContainer) return

    // Clear existing content
    carouselImages.innerHTML = ""
    carouselIndicators.innerHTML = ""
    if (carouselThumbnails) carouselThumbnails.innerHTML = ""

    const card = modal.querySelector(".product-detail-card")
    
    if (images.length === 0) {
      carouselContainer.style.display = "none"
      if (card) card.classList.add("no-image")
      if (carouselThumbnails) carouselThumbnails.classList.remove("visible")
      return
    }

    carouselContainer.style.display = "flex"
    if (card) card.classList.remove("no-image")

    // Create image elements
    images.forEach((img, index) => {
      const imgElement = document.createElement("img")
      imgElement.src = img.src
      imgElement.alt = img.alt
      imgElement.classList.add("carousel-image")
      if (index === 0) imgElement.classList.add("active")
      carouselImages.appendChild(imgElement)

      // Create indicator only if more than one image
      if (images.length > 1) {
        const indicator = document.createElement("button")
        indicator.classList.add("carousel-indicator")
        if (index === 0) indicator.classList.add("active")
        indicator.setAttribute("aria-label", `Go to image ${index + 1}`)
        indicator.addEventListener("click", () => goToImage(index))
        carouselIndicators.appendChild(indicator)
      }
    })

    // Create thumbnail strip if more than one image
    if (carouselThumbnails) {
      if (images.length > 1) {
        images.forEach((img, index) => {
          const thumb = document.createElement("button")
          thumb.classList.add("carousel-thumbnail")
          if (index === 0) thumb.classList.add("active")
          thumb.setAttribute("aria-label", `View image ${index + 1}`)

          const thumbImg = document.createElement("img")
          thumbImg.src = img.src
          thumbImg.alt = img.alt
          thumb.appendChild(thumbImg)

          thumb.addEventListener("click", (e) => {
            e.stopPropagation()
            goToImage(index)
          })
          carouselThumbnails.appendChild(thumb)
        })
        carouselThumbnails.classList.add("visible")
      } else {
        carouselThumbnails.classList.remove("visible")
      }
    }

    // Show/hide arrows and indicators based on number of images
    const prevBtn = document.getElementById("carouselPrev")
    const nextBtn = document.getElementById("carouselNext")
    if (prevBtn) prevBtn.style.display = images.length > 1 ? "flex" : "none"
    if (nextBtn) nextBtn.style.display = images.length > 1 ? "flex" : "none"
    if (carouselIndicators) carouselIndicators.style.display = images.length > 1 ? "flex" : "none"

    currentImageIndex = 0
  }

  function goToImage(index, direction) {
    const images = document.querySelectorAll(".carousel-image")
    const indicators = document.querySelectorAll(".carousel-indicator")
    const thumbnails = document.querySelectorAll(".carousel-thumbnail")
    if (images.length === 0 || index === currentImageIndex) return

    const dir = direction || (index > currentImageIndex ? 'next' : 'prev')

    // Clear all inline styles and classes from every image
    images.forEach(img => {
      img.style.transform = ""
      img.style.opacity = ""
      img.classList.remove("active", "exit-left", "exit-right")
    })

    // Old image: exits in opposite direction
    const oldImg = images[currentImageIndex]
    if (oldImg) {
      oldImg.classList.add(dir === 'next' ? "exit-left" : "exit-right")
    }

    // New image: start offscreen, then animate in
    const newImg = images[index]
    if (newImg) {
      // Set starting position class (opposite of exit direction)
      newImg.classList.add(dir === 'next' ? "exit-right" : "exit-left")
      // Force layout, then switch to active
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          newImg.classList.remove("exit-left", "exit-right")
          newImg.classList.add("active")
        })
      })
    }

    // Update indicators
    indicators.forEach((ind, i) => ind.classList.toggle("active", i === index))

    // Update thumbnails and auto-scroll
    thumbnails.forEach((thumb, i) => thumb.classList.toggle("active", i === index))
    if (thumbnails.length > 0 && thumbnails[index]) {
      const container = document.getElementById("carouselThumbnails")
      if (container) {
        const thumb = thumbnails[index]
        const containerRect = container.getBoundingClientRect()
        const thumbRect = thumb.getBoundingClientRect()
        const scrollLeft = thumb.offsetLeft - container.offsetLeft - (containerRect.width / 2) + (thumbRect.width / 2)
        container.scrollTo({ left: scrollLeft, behavior: "smooth" })
      }
    }

    currentImageIndex = index
  }

  function nextImage() {
    const images = document.querySelectorAll(".carousel-image")
    if (images.length <= 1) return
    goToImage((currentImageIndex + 1) % images.length, 'next')
  }

  function prevImage() {
    const images = document.querySelectorAll(".carousel-image")
    if (images.length <= 1) return
    goToImage((currentImageIndex - 1 + images.length) % images.length, 'prev')
  }

  // ---- Image carousel touch/drag ----
  const carouselImagesEl = document.getElementById("carouselImages")
  if (carouselImagesEl) {
    let startX = 0, startY = 0, isDragging = false, locked = false, isHoriz = false

    carouselImagesEl.addEventListener("touchstart", e => {
      const imgs = document.querySelectorAll(".carousel-image")
      if (imgs.length <= 1) return
      startX = e.touches[0].clientX
      startY = e.touches[0].clientY
      isDragging = true; locked = false; isHoriz = false
      carouselImagesEl.classList.add("no-transition")
    }, { passive: true })

    carouselImagesEl.addEventListener("touchmove", e => {
      if (!isDragging) return
      const dx = e.touches[0].clientX - startX
      const dy = e.touches[0].clientY - startY
      if (!locked) {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          locked = true
          isHoriz = Math.abs(dx) > Math.abs(dy)
        }
        return
      }
      if (!isHoriz) { isDragging = false; carouselImagesEl.classList.remove("no-transition"); return }

      const imgs = document.querySelectorAll(".carousel-image")
      const w = carouselImagesEl.offsetWidth
      // Move current image
      const cur = imgs[currentImageIndex]
      if (cur) { cur.style.transform = `translateX(${dx}px)`; cur.style.opacity = "1" }
      // Peek adjacent image
      if (dx < 0) {
        const ni = (currentImageIndex + 1) % imgs.length
        if (imgs[ni]) { imgs[ni].style.transform = `translateX(${w + dx}px)`; imgs[ni].style.opacity = "1" }
      } else {
        const pi = (currentImageIndex - 1 + imgs.length) % imgs.length
        if (imgs[pi]) { imgs[pi].style.transform = `translateX(${-w + dx}px)`; imgs[pi].style.opacity = "1" }
      }
    }, { passive: true })

    carouselImagesEl.addEventListener("touchend", e => {
      if (!isDragging || !isHoriz) { isDragging = false; carouselImagesEl.classList.remove("no-transition"); return }
      isDragging = false
      carouselImagesEl.classList.remove("no-transition")
      const dx = e.changedTouches[0].clientX - startX
      const w = carouselImagesEl.offsetWidth
      const imgs = document.querySelectorAll(".carousel-image")

      if (Math.abs(dx) > w * 0.2) {
        // Commit slide
        if (dx < 0) goToImage((currentImageIndex + 1) % imgs.length, 'next')
        else goToImage((currentImageIndex - 1 + imgs.length) % imgs.length, 'prev')
      } else {
        // Snap back — clean up inline styles
        imgs.forEach((img, i) => {
          img.style.transform = ""
          img.style.opacity = ""
          if (i === currentImageIndex) { img.classList.add("active") }
          else { img.classList.remove("active") }
        })
      }
    }, { passive: true })
  }

  // ---- Product-level swipe (swipe on card content to go to next/prev product) ----
  const detailContent = modal.querySelector(".product-detail-content")
  if (detailContent) {
    let pStartX = 0, pStartY = 0, pDragging = false, pLocked = false, pIsHoriz = false

    detailContent.addEventListener("touchstart", e => {
      pStartX = e.touches[0].clientX
      pStartY = e.touches[0].clientY
      pDragging = true; pLocked = false; pIsHoriz = false
    }, { passive: true })

    detailContent.addEventListener("touchmove", e => {
      if (!pDragging) return
      const dx = e.touches[0].clientX - pStartX
      const dy = e.touches[0].clientY - pStartY
      if (!pLocked) {
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
          pLocked = true
          pIsHoriz = Math.abs(dx) > Math.abs(dy)
        }
      }
    }, { passive: true })

    detailContent.addEventListener("touchend", e => {
      if (!pDragging || !pIsHoriz) { pDragging = false; return }
      pDragging = false
      const dx = e.changedTouches[0].clientX - pStartX
      if (Math.abs(dx) < 60) return // minimum swipe distance

      // Get the current product list (filtered)
      const currentProducts = getFilteredProducts()
      if (!currentProducts || currentProducts.length <= 1 || !currentProduct) return

      const currentIdx = currentProducts.findIndex(p => p.slug === currentProduct.slug)
      if (currentIdx === -1) return

      let targetIdx
      if (dx < 0) {
        // Swipe left → next product
        targetIdx = (currentIdx + 1) % currentProducts.length
      } else {
        // Swipe right → prev product
        targetIdx = (currentIdx - 1 + currentProducts.length) % currentProducts.length
      }

      openModal(currentProducts[targetIdx])
    }, { passive: true })
  }

  // Event listeners
  productsGrid.addEventListener("click", (e) => {
    const productCard = e.target.closest(".product-card")
    if (!productCard) return

    const productSlug = productCard.getAttribute("data-product-slug")
    if (!productSlug) return

    const product = allProducts.find((p) => p.slug === productSlug)
    if (!product) return

    // Don't open modal if clicking on share button, WhatsApp button, or cart controls
    if (e.target.closest(".share-btn") || e.target.closest(".whatsapp-btn") || e.target.closest(".btn-add-to-cart") || e.target.closest(".qty-stepper")) {
      return
    }

    e.preventDefault()
    e.stopPropagation()

    openModal(product)
  })

  if (closeBtn) {
    closeBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      closeModal()
    })
  }

  // Next/Prev Product Navigation
  function navigateProduct(direction) {
    const currentProducts = getFilteredProducts()
    if (!currentProducts || currentProducts.length <= 1 || !currentProduct) return

    const currentIdx = currentProducts.findIndex(p => p.slug === currentProduct.slug)
    if (currentIdx === -1) return

    let targetIdx
    if (direction === 'next') {
      targetIdx = (currentIdx + 1) % currentProducts.length
    } else {
      targetIdx = (currentIdx - 1 + currentProducts.length) % currentProducts.length
    }
    
    openModal(currentProducts[targetIdx])
  }

  const navPrevBtn = document.getElementById("modalProductPrev")
  const navNextBtn = document.getElementById("modalProductNext")
  const navPrevGlobalBtn = document.getElementById("modalProductPrevGlobal")
  const navNextGlobalBtn = document.getElementById("modalProductNextGlobal")

  if (navPrevBtn) {
    navPrevBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('prev')
    })
  }

  if (navNextBtn) {
    navNextBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('next')
    })
  }
  
  if (navPrevGlobalBtn) {
    navPrevGlobalBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('prev')
    })
  }

  if (navNextGlobalBtn) {
    navNextGlobalBtn.addEventListener("click", (e) => {
      e.preventDefault()
      e.stopPropagation()
      navigateProduct('next')
    })
  }

  if (backdrop) {
    backdrop.addEventListener("click", () => {
      closeModal()
    })
  }

  // Carousel navigation
  const prevBtn = document.getElementById("carouselPrev")
  const nextBtn = document.getElementById("carouselNext")

  if (prevBtn) {
    prevBtn.addEventListener("click", (e) => {
      e.stopPropagation()
      prevImage()
    })
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", (e) => {
      e.stopPropagation()
      nextImage()
    })
  }

  // Keyboard navigation
  document.addEventListener("keydown", (e) => {
    if (!modal.classList.contains("active")) return

    if (e.key === "Escape") {
      closeModal()
    } else if (e.key === "ArrowLeft") {
      prevImage()
    } else if (e.key === "ArrowRight") {
      nextImage()
    }

  })
}

function initializeProductsPage() {
  // Flatten all products from categories
  allProducts = []
  window.productsData.categories.forEach((category) => {
    category.products.forEach((product) => {
      allProducts.push({
        ...product,
        category: category.slug,
        categoryName: category.name,
      })
    })
  })

  // Load categories sidebar
  loadCategoriesSidebar()
  updateCategoryTrigger()

  bindGridCartControls()
  loadProducts()


  // Setup search functionality
  const searchInput = document.getElementById("searchInput")
  if (searchInput) {
    searchInput.addEventListener("input", handleSearch)
  }

  // Initialize mobile dropdown
  initializeMobileDropdown()

  // Check for category parameter in URL
  const urlParams = new URLSearchParams(window.location.search)
  const categoryParam = urlParams.get("category")
  if (categoryParam) {
    selectCategory(categoryParam, { updateUrl: false })
  }
  
  // Re-run routing strictly after allProducts is hydrated
  handleURLRouting()
}

function initializeMobileDropdown() {
  const sidebar = document.querySelector(".categories-sidebar")
  if (!sidebar) return

  // Make the sidebar clickable to toggle dropdown (only on the ::before pseudo-element area)
  sidebar.addEventListener("click", (e) => {
    // Don't toggle if clicking on a category item
    if (e.target.closest(".category-item")) {
      return
    }

    // Toggle dropdown only on mobile
    if (window.innerWidth <= 768) {
      sidebar.classList.toggle("active")
      const categoryList = document.getElementById("categoryList")
      if (categoryList) {
        categoryList.classList.toggle("active")
      }
    }
  })

  // Close dropdown when clicking outside
  document.addEventListener("click", (e) => {
    if (window.innerWidth <= 768 && sidebar && !sidebar.contains(e.target)) {
      sidebar.classList.remove("active")
      const categoryList = document.getElementById("categoryList")
      if (categoryList) {
        categoryList.classList.remove("active")
      }
    }
  })
}

function loadCategoriesSidebar() {
  const categoryList = document.getElementById("categoryList")
  if (!categoryList) return

  const allCategoryItem = `
    <a href="#" class="category-item ${currentCategory === "all" ? "active" : ""}" onclick="selectCategory('all')">
      All Categories
    </a>
  `

  const categoryItems = window.productsData.categories
    .map(
      (category) => `
      <a href="#" class="category-item ${currentCategory === category.slug ? "active" : ""}" onclick="selectCategory('${category.slug}')">
        ${category.name}
      </a>
    `,
    )
    .join("")

  categoryList.innerHTML = allCategoryItem + categoryItems
  updateCategoryTrigger()
}

function selectCategory(categorySlug, options = {}) {
  const { updateUrl = true } = options
  currentCategory = categorySlug

  // Update active state in sidebar
  document.querySelectorAll(".category-item").forEach((item) => {
    item.classList.remove("active")
  })

  const activeItem = document.querySelector(`[onclick="selectCategory('${categorySlug}')"]`)
  if (activeItem) {
    activeItem.classList.add("active")
  }

  updateCategoryTrigger()

  // Update URL without page reload - proper URL handling
  if (updateUrl) {
    const newUrl = categorySlug === "all" ? baseUrl : `${baseUrl}?category=${categorySlug}`
    if (window.location.href !== newUrl) {
      window.history.pushState({}, "", newUrl)
    }
  }

  // Close mobile dropdown if open
  if (window.innerWidth <= 768) {
    const sidebar = document.querySelector(".categories-sidebar")
    const categoryList = document.getElementById("categoryList")
    if (sidebar) sidebar.classList.remove("active")
    if (categoryList) categoryList.classList.remove("active")
  }

  // Load filtered products
  loadProducts()
}

// Returns the currently filtered product list (same logic as loadProducts)
function getFilteredProducts() {
  const searchInput = document.getElementById("searchInput")
  const searchTerm = searchInput && searchInput.value.trim() ? searchInput.value.toLowerCase().trim() : ""

  if (searchTerm) {
    return allProducts.filter((product) => {
      const matchName = product.name.toLowerCase().includes(searchTerm);
      const matchBrand = product.brand && product.brand.toLowerCase().includes(searchTerm);
      const matchTags = product.tags && product.tags.some(t => {
        const lowerT = t.toLowerCase();
        if (searchTerm === 'egg' && lowerT.includes('eggless')) return false;
        return lowerT.includes(searchTerm);
      });
      return matchName || matchBrand || matchTags;
    });
  } else if (currentCategory !== "all") {
    return allProducts.filter((product) => product.category === currentCategory)
  }
  return allProducts
}

// ─── Popular Products Strip ──────────────────────────────────────────────────

function loadProducts() {
  const productsGrid = document.getElementById("productsGrid")
  if (!productsGrid) return

  const searchInput = document.getElementById("searchInput")
  const searchTerm = searchInput && searchInput.value.trim() ? searchInput.value.toLowerCase().trim() : ""

  let filteredProducts = allProducts

  // If searching, search across all categories; otherwise filter by selected category
  if (searchTerm) {
    filteredProducts = allProducts.filter((product) => {
      const matchName = product.name.toLowerCase().includes(searchTerm);
      const matchBrand = product.brand && product.brand.toLowerCase().includes(searchTerm);
      const matchTags = product.tags && product.tags.some(t => {
        const lowerT = t.toLowerCase();
        if (searchTerm === 'egg' && lowerT.includes('eggless')) return false;
        return lowerT.includes(searchTerm);
      });
      return matchName || matchBrand || matchTags;
    });
  } else if (currentCategory !== "all") {
    filteredProducts = allProducts.filter((product) => product.category === currentCategory)
  }

  if (filteredProducts.length === 0) {
    productsGrid.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-box-open"></i>
        <h3>No products found</h3>
        <p>Try adjusting your search or selecting a different category.</p>
      </div>
    `
    return
  }

  productsGrid.innerHTML = filteredProducts
    .map(
      (product) => {
        const shortName = product.shortName || product.name;
        let tagsHtml = '';
        if (product.brand || (product.tags && product.tags.length)) {
           tagsHtml = `<div class="product-card-tags">`;
           if (product.brand) tagsHtml += `<span class="product-tag brand-tag">${product.brand}</span>`;
           if (product.tags) {
             product.tags.forEach(t => {
               const lowerT = t.toLowerCase();
               if (lowerT !== 'gluten free') {
                 tagsHtml += `<span class="product-tag">${t}</span>`;
               }
             });
           }
           tagsHtml += `</div>`;
        }

        return `
      <div class="product-card" data-product-slug="${product.slug}">
            <button class="share-btn" onclick="shareProduct('${product.slug}', event)" title="Share Product">
              <i class="fas fa-share"></i>
            </button>
        <div class="product-image">
          <img src="${product.image}" alt="${product.name}" loading="lazy" onerror="handleImageError(this);">
        </div>
        <div class="product-info">
          ${tagsHtml}
          <h3 class="product-name">${shortName}</h3>
          <div class="product-card-actions">
            <a href="https://api.whatsapp.com/send?phone=919871124465&text=I%20would%20like%20to%20order%20${encodeURIComponent(product.name)}"
               target="_blank" 
               class="whatsapp-btn"
               onclick="event.stopPropagation()">
              <i class="fab fa-whatsapp"></i>
              <span class="order-text">Order</span>
            </a>
            <div class="qty-stepper" id="stepper-${product.slug}" style="display:none;">
              <button class="qty-step-btn qty-step-minus" data-slug="${product.slug}" aria-label="Decrease">−</button>
              <span class="qty-step-val" id="stepval-${product.slug}">1</span>
              <button class="qty-step-btn qty-step-plus" data-slug="${product.slug}" aria-label="Increase">+</button>
            </div>
            <button class="btn-add-to-cart" id="cartbtn-${product.slug}" data-slug="${product.slug}" title="Add to Cart">
              <i class="fas fa-shopping-cart"></i>
            </button>
          </div>
        </div>
      </div>
    `;}
    )
    .join("")

  productsGrid.querySelectorAll('.product-card').forEach(card => syncGridCard(card))
}

function handleSearch() {
  loadProducts()
}

function syncGridCard(card) {
  if (!card) return
  const qty = window.GFICart.getCart()
    .filter(item => item.slug === card.dataset.productSlug)
    .reduce((sum, item) => sum + item.qty, 0)
  card.querySelector('.qty-step-val').textContent = qty
  card.querySelector('.qty-stepper').style.display = qty ? 'flex' : 'none'
  card.querySelector('.btn-add-to-cart').style.display = qty ? 'none' : 'flex'
  card.querySelector('.product-card-actions').classList.toggle('in-cart-mode', qty > 0)
}

function bindGridCartControls() {
  const grid = document.getElementById('productsGrid')
  grid.addEventListener('click', event => {
    const button = event.target.closest('.btn-add-to-cart, .qty-step-btn')
    if (!button) return
    const product = allProducts.find(p => p.slug === button.dataset.slug)
    if (!product) return
    if (packOptions(product).length) {
      window.openProductModal(product)
      return
    }
    const item = window.GFICart.getCart().find(item => item.slug === product.slug)
    if (item) {
      const delta = button.matches('.qty-step-minus') ? -1 : 1
      window.GFICart.updateQty(item.key, item.qty + delta)
    } else {
      window.GFICart.addToCart(product, 1, product.weight, displayPrice(product.price))
    }
    syncGridCard(button.closest('.product-card'))
  })
}

function initializeMobileDropdown() {
  const sidebar = document.querySelector(".categories-sidebar")
  const trigger = document.getElementById("categoryTrigger")
  if (!sidebar || !trigger) return

  trigger.addEventListener("click", (e) => {
    e.preventDefault()
    sidebar.classList.toggle("active")
    const categoryList = document.getElementById("categoryList")
    if (categoryList) {
      categoryList.classList.toggle("active")
    }
  })

  document.addEventListener("click", (e) => {
    if (!sidebar.contains(e.target)) {
      sidebar.classList.remove("active")
      const categoryList = document.getElementById("categoryList")
      if (categoryList) {
        categoryList.classList.remove("active")
      }
    }
  })
}

function updateCategoryTrigger() {
  const trigger = document.getElementById("categoryTrigger")
  if (!trigger) return
  if (currentCategory === "all") {
    trigger.textContent = "All Categories"
  } else {
    const category = window.productsData.categories.find((cat) => cat.slug === currentCategory)
    trigger.textContent = category ? category.name : "Categories"
  }
}

function shareProduct(productSlug, event) {
  event.stopPropagation()

  const product = allProducts.find((p) => p.slug === productSlug)
  if (!product) return

  // Create proper shareable URL
  const categoryParam = currentCategory !== "all" ? `?category=${currentCategory}&` : "?"
  const productUrl = `${baseUrl}${categoryParam}product=${productSlug}`
  const shareText = `Check out this gluten-free product: ${product.name} from Gluten Free India`

  // Check if native sharing is available (Android/iOS)
  if (navigator.share) {
    navigator
      .share({
        title: product.name,
        text: shareText,
        url: productUrl,
      })
      .catch((error) => {
        console.log("Error sharing:", error)
        fallbackShare(productUrl, shareText)
      })
  } else {
    fallbackShare(productUrl, shareText)
  }
}

function fallbackShare(url, text) {
  // Try to copy to clipboard first
  if (navigator.clipboard) {
    navigator.clipboard
      .writeText(url)
      .then(() => {
        showNotification("Product link copied to clipboard!", "success")
      })
      .catch(() => {
        // If clipboard fails, show share options
        showShareOptions(url, text)
      })
  } else {
    showShareOptions(url, text)
  }
}

function showShareOptions(url, text) {
  // Create a simple share menu
  const shareMenu = document.createElement("div")
  shareMenu.className = "share-menu"
  shareMenu.innerHTML = `
    <div class="share-menu-content">
      <h4>Share Product</h4>
      <div class="share-options">
        <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(text + " " + url)}" target="_blank" class="share-option">
          <i class="fab fa-whatsapp"></i>
          WhatsApp
        </a>
        <button onclick="copyToClipboard('${url}')" class="share-option">
          <i class="fas fa-copy"></i>
          Copy Link
        </button>
      </div>
      <button onclick="closeShareMenu()" class="share-close">Close</button>
    </div>
  `

  document.body.appendChild(shareMenu)
  setTimeout(() => shareMenu.classList.add("active"), 10)
}

function copyToClipboard(text) {
  // Fallback for older browsers
  const textArea = document.createElement("textarea")
  textArea.value = text
  document.body.appendChild(textArea)
  textArea.select()
  document.execCommand("copy")
  document.body.removeChild(textArea)
  showNotification("Link copied to clipboard!", "success")
  closeShareMenu()
}

function closeShareMenu() {
  const shareMenu = document.querySelector(".share-menu")
  if (shareMenu) {
    shareMenu.remove()
  }
}

// URL Routing - Fixed to handle proper URL structure
function handleURLRouting() {
  const urlParams = new URLSearchParams(window.location.search)
  const categoryParam = urlParams.get("category")
  const productParam = urlParams.get("product")

  // Handle category first
  const targetCategory = categoryParam || "all"
  if (targetCategory !== currentCategory) {
    selectCategory(targetCategory, { updateUrl: false })
  }
  
  // Handle product modal
  if (productParam && allProducts && allProducts.length > 0) {
    const product = allProducts.find((p) => p.slug === productParam)
    if (product && window.openProductModal) {
      window.openProductModal(product, { updateUrl: false })
    }
  } else if (window.closeProductModal) {
    window.closeProductModal({ updateUrl: false })
  }
}

// Handle browser back/forward buttons
window.addEventListener("popstate", () => {
  handleURLRouting()
})

// Make functions globally available
window.selectCategory = selectCategory
window.shareProduct = shareProduct

// Declare showNotification function
function showNotification(message, type) {
  // Create notification element
  const notification = document.createElement("div")
  notification.className = `notification notification-${type}`
  notification.innerHTML = `
    <div class="notification-content">
      <i class="fas fa-${type === "success" ? "check-circle" : "exclamation-circle"}"></i>
      <span>${message}</span>
    </div>
  `

  // Add notification styles if not already present
  if (!document.querySelector("#notification-styles")) {
    const styles = document.createElement("style")
    styles.id = "notification-styles"
    styles.textContent = `
      .notification {
        position: fixed;
        top: 100px;
        right: 20px;
        background: white;
        padding: 1rem 1.5rem;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
        z-index: 4000;
        transform: translateX(400px);
        transition: transform 0.3s ease;
        border-left: 4px solid var(--primary-color);
      }
      .notification.show {
        transform: translateX(0);
      }
      .notification-success {
        border-left-color: #10b981;
      }
      .notification-error {
        border-left-color: #ef4444;
      }
      .notification-content {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
      .notification-success i {
        color: #10b981;
      }
      .notification-error i {
        color: #ef4444;
      }
    `
    document.head.appendChild(styles)
  }

  document.body.appendChild(notification)

  setTimeout(() => notification.classList.add("show"), 100)
  setTimeout(() => {
    notification.classList.remove("show")
    setTimeout(() => notification.remove(), 300)
  }, 3000)
}
