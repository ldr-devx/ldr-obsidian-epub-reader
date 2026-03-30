// ============================================================
// src/views/HomeView.ts
// ============================================================

import { ItemView, WorkspaceLeaf, Menu } from "obsidian";
import type LdrEpubReaderPlugin from "../../main";
import { Book } from "../models";
import { sortBooks, SortKey } from "../utils/helpers";
import { CategoryModal } from "./CategoryModal";

export const HOME_VIEW_TYPE = "ldr-epub-home";

export class HomeView extends ItemView {
	private plugin: LdrEpubReaderPlugin;
	private currentTab: "library" | "bookshelf" = "library";
	private editMode = false;
	private sortKey: SortKey = "dateAdded";
	private expandedCategory: string | null = null;

	private contentArea: HTMLElement;
	private tabBar: HTMLElement;
	private resizeObserver: ResizeObserver | null = null;
	private gridEl: HTMLElement | null = null;

	// Search state
	private searchQuery = "";
	private searchActive = false;
	private searchInputEl: HTMLInputElement | null = null;
	private searchBarEl: HTMLElement | null = null;
	private searchDebounce: ReturnType<typeof setTimeout> | null = null;

	// Detail modal state
	private detailModalEl: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: LdrEpubReaderPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType() {
		return HOME_VIEW_TYPE;
	}
	getDisplayText() {
		return "LDR | Epub Reader";
	}
	getIcon() {
		return "book-open";
	}

	async onOpen() {
		const root = this.containerEl.children[1] as HTMLElement;
		root.empty();
		root.addClass("ldr-home");
		this.buildHeader(root);
		this.searchBarEl = root.createDiv({ cls: "ldr-search-bar" });
		this.buildSearchBar();
		this.contentArea = root.createDiv({ cls: "ldr-content" });
		//this.setupResizeObserver();
		this.render();
	}

	async onClose() {}

	// ── RESIZE OBSERVER ──────────────────────────────────────────

	private setupResizeObserver() {
		this.resizeObserver = new ResizeObserver(() => {
			this.updateGridCols();
		});
		this.resizeObserver.observe(this.containerEl);
	}

	private updateGridCols() {
		if (!this.gridEl) return;
		const w = this.contentArea.clientWidth;
		// 1 col < 320px, 2 cols < 600px, 3 cols < 900px, 4 cols < 1200px, 5+ cols en más
		const cols = w < 320 ? 1 : w < 600 ? 2 : w < 900 ? 3 : w < 1200 ? 4 : 5;
		this.gridEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
	}

	// ── HEADER ───────────────────────────────────────────────────

	private buildHeader(root: HTMLElement) {
		const header = root.createDiv({ cls: "ldr-header" });

		// Edit toggle
		const editToggle = header.createDiv({ cls: "ldr-edit-toggle" });
		editToggle.createDiv({ cls: "ldr-edit-dot" });
		editToggle.createSpan({ text: "Edit", cls: "ldr-edit-label" });
		editToggle.addEventListener("click", () => {
			this.editMode = !this.editMode;
			editToggle.toggleClass("is-active", this.editMode);
			this.render();
		});

		// Tabs (centro)
		this.tabBar = header.createDiv({ cls: "ldr-tabs" });
		this.buildTabs();

		// Right actions
		const actions = header.createDiv({ cls: "ldr-header-actions" });

		// Sort
		const sortBtn = actions.createDiv({
			cls: "ldr-icon-btn",
			attr: { title: "Sort" },
		});
		sortBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="9" y1="18" x2="15" y2="18"/></svg>`;
		sortBtn.addEventListener("click", (e) => this.showSortMenu(e));

		// Search
		const searchBtn = actions.createDiv({
			cls: "ldr-icon-btn",
			attr: { title: "Search" },
		});
		searchBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>`;
		searchBtn.addEventListener("click", () => this.toggleSearch());
	}

	private buildTabs() {
		this.tabBar.empty();
		(["library", "bookshelf"] as const).forEach((key) => {
			const tab = this.tabBar.createSpan({
				cls: `ldr-tab${this.currentTab === key ? " is-active" : ""}`,
				text: key,
			});
			tab.addEventListener("click", () => {
				this.currentTab = key;
				this.expandedCategory = null;
				this.buildTabs();
				this.render();
			});
		});
	}

	// ── SEARCH ───────────────────────────────────────────────────

	private buildSearchBar() {
		if (!this.searchBarEl) return;
		this.searchBarEl.empty();

		const wrap = this.searchBarEl.createDiv({ cls: "ldr-search-wrap" });

		wrap.createDiv({ cls: "ldr-search-icon" }).innerHTML =
			`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>`;

		this.searchInputEl = wrap.createEl("input", {
			cls: "ldr-search-input",
			attr: {
				type: "text",
				placeholder: "Search by title, author, genre, year...",
			},
		});
		this.searchInputEl.value = this.searchQuery;

		this.searchInputEl.addEventListener("input", (e) => {
			this.searchQuery = (e.target as HTMLInputElement).value;
			if (this.searchDebounce) clearTimeout(this.searchDebounce);
			this.searchDebounce = setTimeout(() => {
				this.searchDebounce = null;
				this.render();
			}, 200);
		});

		this.searchInputEl.addEventListener("keydown", (e) => {
			if (e.key === "Escape") this.toggleSearch();
		});

		if (this.searchQuery) {
			const clear = wrap.createDiv({ cls: "ldr-search-clear" });
			clear.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
			clear.addEventListener("click", () => {
				this.searchQuery = "";
				this.buildSearchBar();
				this.render();
				this.searchInputEl?.focus();
			});
		}
	}

	private toggleSearch() {
		this.searchActive = !this.searchActive;
		this.searchBarEl?.toggleClass("is-active", this.searchActive);

		if (this.searchActive) {
			setTimeout(() => this.searchInputEl?.focus(), 150);
		} else {
			this.searchQuery = "";
			this.buildSearchBar();
			this.render();
		}
	}

	private filterBooks(books: Book[]): Book[] {
		const q = this.searchQuery.toLowerCase().trim();
		if (!q) return books;

		const cats = this.plugin.store.getCategories();

		return books.filter((book) => {
			const fields = [
				book.title,
				book.author,
				book.genre,
				book.synopsis,
				book.publishDate,
				book.language,
				book.publisher,
				book.isbn,
				...book.categories.map(
					(cid) => cats.find((c) => c.id === cid)?.name ?? "",
				),
			];
			return fields.some((f) => (f ?? "").toLowerCase().includes(q));
		});
	}

	// ── RENDER ───────────────────────────────────────────────────

	private render() {
		this.gridEl = null;
		this.contentArea.empty();

		if (this.currentTab === "library") {
			this.renderLibrary();
		} else {
			this.expandedCategory !== null
				? this.renderCategoryExpanded(this.expandedCategory)
				: this.renderBookshelf();
		}
	}

	// ── LIBRARY ──────────────────────────────────────────────────

	private renderLibrary() {
		// Hide recently-read section while searching so results are unambiguous
		if (!this.searchQuery.trim()) {
			const lastRead = this.plugin.store.getLastReadBook();
			if (lastRead) {
				this.renderRecentlyRead(lastRead);
			}
		}

		this.renderBooksGrid(this.plugin.store.getAllBooks());
	}
	// ── RECENTLY READ ────────────────────────────────────────────

	private renderRecentlyRead(book: Book) {
		const section = this.contentArea.createDiv({
			cls: "ldr-section ldr-section--recent",
		});

		const card = section.createDiv({ cls: "ldr-recent-card" });
		const coverWrap = card.createDiv({ cls: "ldr-recent-cover" });
		this.buildCover(coverWrap, book, "recent");

		const info = card.createDiv({ cls: "ldr-recent-info" });
		info.createDiv({ cls: "ldr-recent-label", text: "Recently read" });
		info.createDiv({ cls: "ldr-recent-title", text: book.title });
		info.createDiv({ cls: "ldr-recent-author", text: book.author });

		const state = this.plugin.store.getReadingState(book.id);
		const progress = state?.progress ?? 0;

		const bottomRow = info.createDiv({ cls: "ldr-recent-bottom" });
		bottomRow.createSpan({
			cls: "ldr-recent-pct",
			text: `${Math.round(progress)}%`,
		});

		const pw = bottomRow.createDiv({ cls: "ldr-progress-bar" });
		pw.createDiv({
			cls: "ldr-progress-fill",
			attr: { style: `width:${progress}%` },
		});

		const btn = bottomRow.createDiv({ cls: "ldr-continue-btn" });
		btn.innerHTML = `continue <span class="ldr-continue-arrow">→</span>`;

		card.addEventListener("click", () =>
			this.plugin.openReaderForBook(book.id),
		);
	}

	// ── BOOKS GRID (lista 2-col con portada + info) ───────────────

	private renderBooksGrid(books: Book[]) {
		const section = this.contentArea.createDiv({ cls: "ldr-section" });
		const hdr = section.createDiv({ cls: "ldr-section-hdr" });
		hdr.createDiv({ cls: "ldr-section-label", text: "Books" });

		const filtered = this.filterBooks(books);
		const sorted = sortBooks(filtered, this.sortKey);

		if (this.searchQuery.trim()) {
			hdr.createDiv({
				cls: "ldr-search-count",
				text: `${sorted.length} result${sorted.length !== 1 ? "s" : ""}`,
			});
		}

		if (sorted.length === 0) {
			const empty = section.createDiv({ cls: "ldr-empty" });
			empty.createDiv({
				cls: "ldr-empty-icon",
				text: this.searchQuery ? "🔍" : "📚",
			});
			empty.createDiv({
				cls: "ldr-empty-title",
				text: this.searchQuery ? "No results" : "No books yet",
			});
			empty.createDiv({
				cls: "ldr-empty-desc",
				text: this.searchQuery
					? "Try a different search term"
					: `Add .epub files to the "${this.plugin.store.getLibraryFolder()}" folder`,
			});
			return;
		}

		this.gridEl = section.createDiv({ cls: "ldr-grid" });
		sorted.forEach((book) => this.renderBookCard(this.gridEl!, book));
	}

	private renderBookCard(parent: HTMLElement, book: Book) {
		const card = parent.createDiv({ cls: "ldr-book-card" });
		const coverWrap = card.createDiv({ cls: "ldr-book-cover-wrap" });
		this.buildCover(coverWrap, book, "grid");

		if (this.editMode) {
			const overlay = coverWrap.createDiv({ cls: "ldr-edit-overlay" });

			const catBtn = overlay.createDiv({ cls: "ldr-edit-action" });
			catBtn.innerHTML = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
			catBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				this.showCategoryMenu(e, book);
			});
		}

		const info = card.createDiv({ cls: "ldr-book-info" });
		info.createDiv({ cls: "ldr-book-title", text: book.title });
		info.createDiv({ cls: "ldr-book-author", text: book.author });

		const state = this.plugin.store.getReadingState(book.id);
		if (state && state.progress > 0) {
			const pb = info.createDiv({
				cls: "ldr-progress-bar ldr-progress-bar--card",
			});
			pb.createDiv({
				cls: "ldr-progress-fill",
				attr: { style: `width:${state.progress}%` },
			});
		}

		if (!this.editMode) {
			card.addEventListener("click", () =>
				this.showBookDetailModal(book),
			);
		}
	}

	// ── BOOKSHELF ────────────────────────────────────────────────

	private renderBookshelf() {
		const cats = this.plugin.store.getCategories();
		const allBooks = this.plugin.store.getAllBooks();

		if (this.editMode) {
			const addBtn = this.contentArea.createDiv({
				cls: "ldr-add-cat-btn",
			});
			addBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> <span>New category</span>`;
			addBtn.addEventListener("click", () => this.promptNewCategory());
		}

		const grid = this.contentArea.createDiv({ cls: "ldr-cat-grid" });

		cats.forEach((cat) => {
			const books = allBooks.filter((b) => b.categories.includes(cat.id));
			const catCard = grid.createDiv({ cls: "ldr-cat-card" });
			this.buildCategoryPreview(catCard, books);
			catCard.createDiv({ cls: "ldr-cat-name", text: cat.name });
			catCard.createDiv({
				cls: "ldr-cat-count",
				text: `${books.length} book${books.length !== 1 ? "s" : ""}`,
			});
			catCard.addEventListener("click", () => {
				this.expandedCategory = cat.id;
				this.render();
			});

			if (this.editMode) {
				const del = catCard.createDiv({ cls: "ldr-cat-delete" });
				del.innerHTML = `<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
				del.addEventListener("click", async (e) => {
					e.stopPropagation();
					if (confirm(`Delete category "${cat.name}"?`)) {
						await this.plugin.store.removeCategory(cat.id);
						this.render();
					}
				});
			}
		});

		// Finished books
		const finished = allBooks.filter((b) => b.isFinished);
		const finCard = grid.createDiv({
			cls: "ldr-cat-card ldr-cat-card--finished",
		});
		this.buildCategoryPreview(finCard, finished);
		finCard.createDiv({ cls: "ldr-cat-name", text: "Finished" });
		finCard.createDiv({
			cls: "ldr-cat-count",
			text: `${finished.length} book${finished.length !== 1 ? "s" : ""}`,
		});
		finCard.addEventListener("click", () => {
			this.expandedCategory = "__finished__";
			this.render();
		});

		if (cats.length === 0 && !this.editMode) {
			const hint = this.contentArea.createDiv({ cls: "ldr-empty" });
			hint.createDiv({ cls: "ldr-empty-title", text: "No categories" });
			hint.createDiv({
				cls: "ldr-empty-desc",
				text: "Enable edit mode to create categories.",
			});
		}
	}

	// ── CATEGORY EXPANDED ────────────────────────────────────────

	private renderCategoryExpanded(categoryId: string) {
		const allBooks = this.plugin.store.getAllBooks();
		let title = "Finished";
		let books: Book[];

		if (categoryId === "__finished__") {
			books = allBooks.filter((b) => b.isFinished);
		} else {
			const cat = this.plugin.store
				.getCategories()
				.find((c) => c.id === categoryId);
			title = cat?.name ?? "Category";
			books = allBooks.filter((b) => b.categories.includes(categoryId));
		}

		const catHeader = this.contentArea.createDiv({ cls: "ldr-cat-header" });
		const back = catHeader.createDiv({ cls: "ldr-back-btn" });
		back.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>`;
		back.addEventListener("click", () => {
			this.expandedCategory = null;
			this.render();
		});
		catHeader.createDiv({ cls: "ldr-cat-title", text: title });

		if (books.length === 0) {
			const empty = this.contentArea.createDiv({ cls: "ldr-empty" });
			empty.createDiv({ cls: "ldr-empty-title", text: "No books" });
			empty.createDiv({
				cls: "ldr-empty-desc",
				text: "Assign books using edit mode.",
			});
			return;
		}

		this.gridEl = this.contentArea.createDiv({ cls: "ldr-grid" });
		books.forEach((book) => this.renderBookCard(this.gridEl!, book));
		//requestAnimationFrame(() => this.updateGridCols());
	}

	// ── BOOK DETAIL MODAL ────────────────────────────────────────

	private showBookDetailModal(book: Book) {
		this.detailModalEl?.remove();

		const root = this.containerEl.children[1] as HTMLElement;
		this.detailModalEl = root.createDiv({ cls: "ldr-detail-modal" });

		// Overlay
		const overlay = this.detailModalEl.createDiv({
			cls: "ldr-detail-overlay",
		});
		overlay.addEventListener("click", () => this.closeBookDetailModal());

		// Panel
		const panel = this.detailModalEl.createDiv({
			cls: "ldr-detail-panel",
		});

		// Close button
		const closeBtn = panel.createDiv({ cls: "ldr-detail-close" });
		closeBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
		closeBtn.addEventListener("click", () => this.closeBookDetailModal());

		// Content (grid: cover + meta)
		const content = panel.createDiv({ cls: "ldr-detail-content" });

		// Cover
		const coverSection = content.createDiv({
			cls: "ldr-detail-cover-section",
		});
		const coverWrap = coverSection.createDiv({
			cls: "ldr-detail-cover-wrap",
		});
		this.buildCover(coverWrap, book, "grid");

		const state = this.plugin.store.getReadingState(book.id);
		if (state && state.progress > 0) {
			coverSection.createDiv({
				cls: "ldr-detail-progress-badge",
				text: `${Math.round(state.progress)}%`,
			});
		}

		// Metadata
		const metaSection = content.createDiv({
			cls: "ldr-detail-meta-section",
		});
		metaSection.createDiv({
			cls: "ldr-detail-title",
			text: book.title,
		});
		metaSection.createDiv({
			cls: "ldr-detail-author",
			text: book.author,
		});

		const metaGrid = metaSection.createDiv({
			cls: "ldr-detail-meta-grid",
		});

		const addRow = (label: string, value: string) => {
			if (!value || !value.trim()) return;
			const row = metaGrid.createDiv({ cls: "ldr-detail-meta-row" });
			row.createDiv({ cls: "ldr-detail-meta-label", text: label });
			row.createDiv({ cls: "ldr-detail-meta-value", text: value });
		};

		addRow("Genre", book.genre);
		addRow("Language", book.language);
		addRow("Publisher", book.publisher);
		addRow("Published", book.publishDate);
		addRow("ISBN", book.isbn);

		if (book.categories.length > 0) {
			const cats = this.plugin.store.getCategories();
			const catNames = book.categories
				.map((cid) => cats.find((c) => c.id === cid)?.name)
				.filter(Boolean)
				.join(", ");
			if (catNames) addRow("Categories", catNames);
		}

		if (book.synopsis?.trim()) {
			metaSection.createDiv({ cls: "ldr-detail-sep" });
			metaSection.createDiv({
				cls: "ldr-detail-meta-label",
				text: "Synopsis",
			});
			metaSection.createDiv({
				cls: "ldr-detail-synopsis",
				text: book.synopsis,
			});
		}

		if (state) {
			metaSection.createDiv({ cls: "ldr-detail-sep" });
			const progInfo = metaSection.createDiv({
				cls: "ldr-detail-progress-info",
			});
			progInfo.createDiv({
				cls: "ldr-detail-meta-label",
				text: "Reading progress",
			});
			const bar = progInfo.createDiv({ cls: "ldr-progress-bar" });
			bar.createDiv({
				cls: "ldr-progress-fill",
				attr: { style: `width:${state.progress}%` },
			});
			progInfo.createDiv({
				cls: "ldr-detail-progress-text",
				text: `Page ${state.currentPage} of ${state.totalPages} · ${Math.round(state.progress)}%`,
			});
		}

		// Action buttons
		const actions = panel.createDiv({ cls: "ldr-detail-actions" });

		const readBtn = actions.createDiv({
			cls: "ldr-detail-btn ldr-detail-btn--primary",
		});
		readBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg> <span>${state && state.progress > 0 ? "Continue reading" : "Read"}</span>`;
		readBtn.addEventListener("click", () => {
			this.closeBookDetailModal();
			this.plugin.openReaderForBook(book.id);
		});

		const backBtn = actions.createDiv({
			cls: "ldr-detail-btn ldr-detail-btn--secondary",
		});
		backBtn.innerHTML = `<span>Back</span>`;
		backBtn.addEventListener("click", () => this.closeBookDetailModal());

		// Escape key
		const onEscape = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				this.closeBookDetailModal();
				document.removeEventListener("keydown", onEscape);
			}
		};
		document.addEventListener("keydown", onEscape);

		// Animate in
		requestAnimationFrame(() => {
			this.detailModalEl?.addClass("is-visible");
		});
	}

	private closeBookDetailModal() {
		if (!this.detailModalEl) return;
		this.detailModalEl.removeClass("is-visible");
		const el = this.detailModalEl;
		this.detailModalEl = null;
		setTimeout(() => el.remove(), 250);
	}

	// ── COVER ────────────────────────────────────────────────────

	private buildCover(
		parent: HTMLElement,
		book: Book,
		size: "grid" | "fan" | "recent",
	) {
		const cover = parent.createDiv({ cls: `ldr-cover ldr-cover--${size}` });

		if (book.coverPath) {
			// Use adapter.getResourcePath so hidden folders (.ldr-covers) work
			// without requiring Obsidian vault indexing
			const src = this.app.vault.adapter.getResourcePath(book.coverPath);
			const img = cover.createEl("img", {
				cls: "ldr-cover-img",
				attr: { src, alt: book.title },
			});
			img.addEventListener("error", () => {
				img.remove();
				this.buildCoverFallback(cover, book);
			});
			return;
		}

		this.buildCoverFallback(cover, book);
	}

	private buildCoverFallback(cover: HTMLElement, book: Book) {
		cover.addClass("ldr-cover--fallback");
		cover.style.setProperty(
			"--cover-hue",
			String(this.stringToHue(book.title)),
		);
		cover.createDiv({ cls: "ldr-cover-fallback-title", text: book.title });
		cover.createDiv({
			cls: "ldr-cover-fallback-author",
			text: book.author,
		});
	}

	private buildCategoryPreview(parent: HTMLElement, books: Book[]) {
		const preview = parent.createDiv({ cls: "ldr-cat-preview" });
		books.slice(0, 4).forEach((b) => {
			const mini = preview.createDiv({ cls: "ldr-cat-mini-cover" });
			this.buildCover(mini, b, "grid");
		});
		for (let i = books.length; i < 4; i++) {
			preview.createDiv({
				cls: "ldr-cat-mini-cover ldr-cat-mini-cover--empty",
			});
		}
	}

	private stringToHue(str: string): number {
		let h = 0;
		for (let i = 0; i < str.length; i++)
			h = str.charCodeAt(i) + ((h << 5) - h);
		return Math.abs(h) % 360;
	}

	// ── MENUS ────────────────────────────────────────────────────

	private showSortMenu(e: MouseEvent) {
		const menu = new Menu();
		[
			{ key: "dateAdded" as SortKey, label: "Date added" },
			{ key: "title" as SortKey, label: "Title" },
			{ key: "author" as SortKey, label: "Author" },
		].forEach(({ key, label }) => {
			menu.addItem((item) => {
				item.setTitle(label);
				if (this.sortKey === key) item.setIcon("check");
				item.onClick(() => {
					this.sortKey = key;
					this.render();
				});
			});
		});
		menu.showAtMouseEvent(e);
	}

	private showCategoryMenu(e: MouseEvent, book: Book) {
		const menu = new Menu();
		const cats = this.plugin.store.getCategories();

		if (cats.length === 0) {
			menu.addItem((i) =>
				i
					.setTitle("No categories — create them in Bookshelf")
					.setDisabled(true),
			);
		} else {
			cats.forEach((cat) => {
				const inCat = book.categories.includes(cat.id);
				menu.addItem((item) => {
					item.setTitle(cat.name);
					if (inCat) item.setIcon("check");
					item.onClick(async () => {
						book.categories = inCat
							? book.categories.filter((id) => id !== cat.id)
							: [...book.categories, cat.id];
						await this.plugin.store.upsertBook(book);
						this.render();
					});
				});
			});
		}

		menu.addSeparator();
		menu.addItem((item) => {
			item.setTitle(
				book.isFinished ? "Mark as unfinished" : "Mark as finished",
			);
			item.setIcon(book.isFinished ? "x" : "check-circle");
			item.onClick(async () => {
				book.isFinished = !book.isFinished;
				await this.plugin.store.upsertBook(book);
				this.render();
			});
		});

		menu.showAtMouseEvent(e);
	}

	private promptNewCategory() {
		// En lugar de prompt(), abrimos nuestro Modal personalizado
		new CategoryModal(this.app, async (name) => {
			// Este código se ejecuta SOLO cuando el usuario hace clic en "Crear"
			await this.plugin.store.addCategory(name);
			this.render(); // Refresca la biblioteca para mostrar la nueva categoría
		}).open();
	}

	refresh() {
		this.render();
	}
}
