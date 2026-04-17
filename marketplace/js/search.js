/**
 * search.js — Real-time search and category filtering logic.
 */

/**
 * Filter products by search query and/or category.
 * @param {Array}  products     — full product list
 * @param {string} query        — user's search string
 * @param {string} category     — selected category ("All" = no filter)
 * @returns {Array}             — filtered product array
 */
export function filterProducts(products, query = "", category = "All") {
  const q = query.trim().toLowerCase();

  return products.filter((product) => {
    // Category filter
    const matchesCategory = category === "All" || product.category === category;

    // Text filter: title, category, tags
    const searchFields = [
      product.title,
      product.category,
      ...(product.tags || []),
    ]
      .join(" ")
      .toLowerCase();

    const matchesQuery = q === "" || searchFields.includes(q);

    return matchesCategory && matchesQuery;
  });
}

/**
 * Attach a debounced input handler to the search field.
 * @param {HTMLInputElement} inputEl   — the search <input>
 * @param {Function}         callback  — called with (queryString)
 * @param {number}           delay     — debounce ms (default 200)
 */
export function initSearch(inputEl, callback, delay = 200) {
  if (!inputEl) return;

  let timer;
  inputEl.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(inputEl.value), delay);
  });

  // Clear button
  const clearBtn = document.getElementById("search-clear");
  if (clearBtn) {
    inputEl.addEventListener("input", () => {
      clearBtn.style.opacity = inputEl.value ? "1" : "0";
      clearBtn.style.pointerEvents = inputEl.value ? "auto" : "none";
    });
    clearBtn.addEventListener("click", () => {
      inputEl.value = "";
      clearBtn.style.opacity = "0";
      clearBtn.style.pointerEvents = "none";
      callback("");
      inputEl.focus();
    });
  }
}