// 全局变量
let blogStructure = null;
let currentArticle = null;

// 文章路径在 URL 中的前缀
const ARTICLE_PATH_PREFIX = '/article/';

// 从当前 URL 解析出文章路径（无则返回 null）
function getArticlePathFromUrl() {
    const pathname = window.location.pathname;
    if (!pathname.startsWith(ARTICLE_PATH_PREFIX)) return null;
    const encoded = pathname.slice(ARTICLE_PATH_PREFIX.length);
    if (!encoded) return null;
    try {
        return decodeURIComponent(encoded);
    } catch (_) {
        return null;
    }
}

// 显示欢迎页（无文章时的状态）
function showWelcome() {
    const articleContainer = document.getElementById('article-container');
    articleContainer.innerHTML = `
        <div class="welcome">
            <h1>欢迎来到我的博客</h1>
            <p>请从左侧选择文章阅读</p>
        </div>
    `;
    currentArticle = null;
    clearTOC();
    document.querySelectorAll('.article-item').forEach(item => item.classList.remove('active'));
}

// 根据当前 URL 加载对应文章（用于首次进入 /article/xxx 或浏览器前进/后退）
function loadArticleFromUrl() {
    const path = getArticlePathFromUrl();
    if (path) {
        loadArticle(path).then(() => highlightArticleByPath(path));
    } else {
        showWelcome();
    }
}

// Lucide 风格图标（与参考样式一致）
const CHEVRON_RIGHT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tag-chevron" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>';
const FOLDER_SVG_CLOSED = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tag-folder-icon" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"></path></svg>';
const FOLDER_SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tag-folder-icon" aria-hidden="true"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"></path></svg>';
const FILE_TEXT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tag-file-icon" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path><path d="M14 2v4a2 2 0 0 0 2 2h4"></path><path d="M10 9H8"></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg>';

// 高亮指定路径的文章项，并展开其所在标签
function highlightArticleByPath(path) {
    document.querySelectorAll('.article-item').forEach(item => {
        item.classList.toggle('active', item.dataset.path === path);
    });
    const item = Array.from(document.querySelectorAll('.article-item')).find(el => el.dataset.path === path);
    if (item) {
        let parent = item.closest('.tag-content');
        while (parent) {
            const title = parent.previousElementSibling;
            if (title && title.classList.contains('tag-title')) {
                title.classList.add('expanded');
                const icon = title.querySelector('.folder-icon');
                if (icon) icon.innerHTML = FOLDER_SVG_OPEN;
                parent.classList.add('show');
            }
            parent = parent.parentElement?.closest('.tag-content');
        }
    }
}

// 初始化侧边栏收起/展开
function initSidebarCollapse() {
    const sidebar = document.getElementById('sidebar');
    const btn = document.getElementById('sidebar-collapse-btn');
    if (!sidebar || !btn) return;
    btn.addEventListener('click', function() {
        const isCollapsed = sidebar.classList.toggle('collapsed');
        btn.setAttribute('aria-label', isCollapsed ? '展开侧边栏' : '收起侧边栏');
    });
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    initSidebarCollapse();
    initTocToggle();
    initScrollSpy();
    loadBlogStructure();
    // 浏览器前进/后退时根据 URL 加载对应文章
    window.addEventListener('popstate', function() {
        loadArticleFromUrl();
    });
});

// 加载博客结构
async function loadBlogStructure() {
    try {
        const response = await fetch('/api/structure');
        blogStructure = await response.json();
        renderTags(blogStructure, document.getElementById('tags-container'));
        // 若当前 URL 指向某篇文章，则加载并高亮
        loadArticleFromUrl();
    } catch (error) {
        console.error('加载博客结构失败:', error);
        showError('加载博客结构失败，请刷新页面重试');
    }
}

// 根据层级计算缩进（与参考样式一致：10px, 22px, 34px...）
function getTagPaddingLeft(level) {
    return 10 + level * 12;
}

// 渲染标签树
function renderTags(structure, container, level = 0) {
    // 渲染子标签（文件夹）
    if (structure.tags && structure.tags.length > 0) {
        structure.tags.forEach(tag => {
            const tagGroup = document.createElement('div');
            tagGroup.className = 'tag-group';
            
            const tagTitle = document.createElement('button');
            tagTitle.type = 'button';
            tagTitle.className = 'tag-title';
            tagTitle.setAttribute('data-level', level);
            tagTitle.style.paddingLeft = getTagPaddingLeft(level) + 'px';
            
            const chevronIcon = document.createElement('span');
            chevronIcon.className = 'tag-title-chevron';
            chevronIcon.innerHTML = CHEVRON_RIGHT_SVG;
            
            const folderIcon = document.createElement('span');
            folderIcon.className = 'folder-icon';
            folderIcon.innerHTML = FOLDER_SVG_CLOSED;
            
            const tagName = document.createElement('span');
            tagName.className = 'tag-name truncate';
            tagName.textContent = tag.name;
            
            tagTitle.appendChild(chevronIcon);
            tagTitle.appendChild(folderIcon);
            tagTitle.appendChild(tagName);
            
            const tagContent = document.createElement('div');
            tagContent.className = 'tag-content';
            
            tagTitle.addEventListener('click', function(e) {
                e.stopPropagation();
                const isExpanded = tagTitle.classList.contains('expanded');
                if (isExpanded) {
                    tagTitle.classList.remove('expanded');
                    tagContent.classList.remove('show');
                    folderIcon.innerHTML = FOLDER_SVG_CLOSED;
                } else {
                    tagTitle.classList.add('expanded');
                    tagContent.classList.add('show');
                    folderIcon.innerHTML = FOLDER_SVG_OPEN;
                }
            });
            
            if (tag.children) {
                renderTags(tag.children, tagContent, level + 1);
            }
            
            tagGroup.appendChild(tagTitle);
            tagGroup.appendChild(tagContent);
            container.appendChild(tagGroup);
        });
    }
    
    // 渲染文章
    if (structure.articles && structure.articles.length > 0) {
        const articleList = document.createElement('div');
        articleList.className = 'article-list';
        
        const articleLevel = level;
        const articlePaddingLeft = getTagPaddingLeft(articleLevel + 1);
        
        structure.articles.forEach(article => {
            const articleItem = document.createElement('button');
            articleItem.type = 'button';
            articleItem.className = 'article-item';
            articleItem.dataset.path = article.path;
            articleItem.style.paddingLeft = articlePaddingLeft + 'px';
            
            const fileIcon = document.createElement('span');
            fileIcon.className = 'article-file-icon';
            fileIcon.innerHTML = FILE_TEXT_SVG;
            
            const nameSpan = document.createElement('span');
            nameSpan.className = 'truncate';
            nameSpan.textContent = article.name;
            
            articleItem.appendChild(fileIcon);
            articleItem.appendChild(nameSpan);
            
            articleItem.addEventListener('click', function(e) {
                e.stopPropagation();
                loadArticle(article.path, article.name);
                document.querySelectorAll('.article-item').forEach(item => {
                    item.classList.remove('active');
                });
                articleItem.classList.add('active');
            });
            
            articleList.appendChild(articleItem);
        });
        
        container.appendChild(articleList);
    }
}

// 加载文章
async function loadArticle(path, title) {
    const articleContainer = document.getElementById('article-container');
    
    // 显示加载中
    articleContainer.innerHTML = '<div class="loading">正在加载文章</div>';
    
    try {
        const response = await fetch(`/api/article/${encodeURIComponent(path)}`);
        
        if (!response.ok) {
            throw new Error('文章加载失败');
        }
        
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }
        
        // 渲染文章
        articleContainer.innerHTML = `
            <article class="article-content">
                <h1>${data.title}</h1>
                <div class="article-body">
                    ${data.content}
                </div>
            </article>
        `;

        // 重新渲染公式
        if (window.MathJax) {
            MathJax.typesetPromise();
        }
        
        currentArticle = data;
        
        // 生成文章目录
        generateTOC();
        
        // 滚动到顶部
        window.scrollTo({ top: 0, behavior: 'smooth' });
        
        // 更新 URL，便于收藏与浏览记录
        const newUrl = ARTICLE_PATH_PREFIX + encodeURIComponent(path);
        if (window.location.pathname !== newUrl) {
            history.pushState({ articlePath: path }, '', newUrl);
        }
    } catch (error) {
        console.error('加载文章失败:', error);
        showError(`加载文章失败: ${error.message}`);
        // 清空目录
        clearTOC();
    }
}

// 显示错误信息
function showError(message) {
    const articleContainer = document.getElementById('article-container');
    articleContainer.innerHTML = `
        <div class="welcome">
            <h1>😕 出错了</h1>
            <p>${message}</p>
        </div>
    `;
}

// 搜索功能（可选扩展）
function searchArticles(keyword) {
    // 这里可以实现文章搜索功能
    console.log('搜索:', keyword);
}

// ========== 文章目录功能 ==========

// 初始化目录切换按钮
function initTocToggle() {
    const toggleBtn = document.getElementById('toc-toggle');
    const tocSidebar = document.getElementById('toc-sidebar');
    const articleContainer = document.getElementById('article-container');
    
    if (toggleBtn) {
        toggleBtn.addEventListener('click', function() {
            const isCollapsed = tocSidebar.classList.toggle('collapsed');
            articleContainer.classList.toggle('toc-collapsed', isCollapsed);
            // also adjust main-content margins so the content stays centered
            const mainContent = document.querySelector('.main-content');
            if (mainContent) {
                mainContent.classList.toggle('toc-collapsed', isCollapsed);
            }
            toggleBtn.setAttribute('aria-label', isCollapsed ? '展开目录' : '收起目录');
        });
    }
}

// 生成文章目录
function generateTOC() {
    const articleBody = document.querySelector('.article-body');
    const tocContent = document.getElementById('toc-content');
    
    if (!articleBody || !tocContent) {
        return;
    }
    
    // 获取所有标题
    const headings = articleBody.querySelectorAll('h1, h2, h3, h4, h5, h6');
    
    if (headings.length === 0) {
        tocContent.innerHTML = '<p class="toc-empty">暂无目录</p>';
        return;
    }
    
    // 为每个标题添加 ID
    headings.forEach((heading, index) => {
        if (!heading.id) {
            heading.id = `heading-${index}`;
        }
    });
    
    // 生成目录 HTML
    let tocHTML = '';
    headings.forEach((heading) => {
        const level = heading.tagName.toLowerCase();
        const text = heading.textContent;
        const id = heading.id;
        
        tocHTML += `
            <a href="#${id}" class="toc-link toc-${level}" data-target="${id}">
                ${text}
            </a>
        `;
    });
    
    tocContent.innerHTML = tocHTML;
    
    // 添加点击事件
    const tocLinks = tocContent.querySelectorAll('.toc-link');
    tocLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const targetId = this.getAttribute('data-target');
            const targetElement = document.getElementById(targetId);
            
            if (targetElement) {
                // 平滑滚动到目标位置
                const offset = 20; // 顶部偏移量
                const elementPosition = targetElement.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset - offset;
                
                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
                
                // 更新活动状态
                updateActiveTocLink(targetId);
            }
        });
    });
}

// 清空目录
function clearTOC() {
    const tocContent = document.getElementById('toc-content');
    if (tocContent) {
        tocContent.innerHTML = '<p class="toc-empty">暂无目录</p>';
    }
}

// 更新当前活动的目录项
function updateActiveTocLink(activeId) {
    const tocLinks = document.querySelectorAll('.toc-link');
    tocLinks.forEach(link => {
        if (link.getAttribute('data-target') === activeId) {
            link.classList.add('active');
        } else {
            link.classList.remove('active');
        }
    });
}

// 初始化滚动监听，自动高亮当前阅读位置
function initScrollSpy() {
    let ticking = false;
    
    window.addEventListener('scroll', function() {
        if (!ticking) {
            window.requestAnimationFrame(function() {
                updateTocOnScroll();
                ticking = false;
            });
            ticking = true;
        }
    });
}

// 滚动时更新目录高亮
function updateTocOnScroll() {
    const articleBody = document.querySelector('.article-body');
    if (!articleBody) return;
    
    const headings = articleBody.querySelectorAll('h1, h2, h3, h4, h5, h6');
    if (headings.length === 0) return;
    
    // 找到当前可见的标题
    let currentHeading = null;
    const scrollPosition = window.pageYOffset + 100; // 100px 偏移量
    
    headings.forEach(heading => {
        const headingTop = heading.offsetTop;
        if (scrollPosition >= headingTop) {
            currentHeading = heading;
        }
    });
    
    if (currentHeading && currentHeading.id) {
        updateActiveTocLink(currentHeading.id);
    }
}
// ========== SVG 播放器统一控制 ==========

document.addEventListener('click', function (e) {

    // 上一张
    if (e.target.classList.contains('svg-prev')) {
        const player = e.target.closest('.svg-player');
        switchSvg(player, -1);
    }

    // 下一张
    if (e.target.classList.contains('svg-next')) {
        const player = e.target.closest('.svg-player');
        switchSvg(player, 1);
    }

});


function switchSvg(player, step) {

    if (!player) return;

    const list = player.dataset.list
        .split(',')
        .map(s => s.trim());   // ⭐ 关键

    let index = Number(player.dataset.index || 0);

    index += step;

    if (index < 0) index = list.length - 1;
    if (index >= list.length) index = 0;

    player.dataset.index = index;

    const img = player.querySelector('.svg-viewer');

    if (img) {
        img.src = list[index];
    }
}