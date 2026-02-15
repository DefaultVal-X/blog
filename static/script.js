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

// 打开文件夹图标的 SVG（供 URL 进入时展开标签使用）
const FOLDER_SVG_OPEN = '<svg aria-hidden="true" focusable="false" class="octicon octicon-file-directory-open-fill" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#7eb8da" stroke-width="2.0" display="inline-block" overflow="visible" style="vertical-align: text-bottom;"><path d="M.513 1.513A1.75 1.75 0 0 1 1.75 1h3.5c.55 0 1.07.26 1.4.7l.9 1.2a.25.25 0 0 0 .2.1H13a1 1 0 0 1 1 1v.5H2.75a.75.75 0 0 0 0 1.5h11.978a1 1 0 0 1 .994 1.117L15 13.25A1.75 1.75 0 0 1 13.25 15H1.75A1.75 1.75 0 0 1 0 13.25V2.75c0-.464.184-.91.513-1.237Z"></path></svg>';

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

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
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

// 渲染标签树
function renderTags(structure, container, level = 0) {
    // 渲染子标签
    if (structure.tags && structure.tags.length > 0) {
        structure.tags.forEach(tag => {
            const tagGroup = document.createElement('div');
            tagGroup.className = 'tag-group';
            
            const tagTitle = document.createElement('div');
            tagTitle.className = 'tag-title';
            
            // 添加展开/收起箭头图标
            const chevronIcon = document.createElement('span');
            chevronIcon.className = 'tag-title-chevron';
            chevronIcon.innerHTML = '<svg aria-hidden="true" focusable="false" class="octicon octicon-chevron-right" viewBox="0 0 12 12" width="12" height="12" fill="currentColor" display="inline-block" overflow="visible" style="vertical-align: text-bottom;"><path d="M4.7 10c-.2 0-.4-.1-.5-.2-.3-.3-.3-.8 0-1.1L6.9 6 4.2 3.3c-.3-.3-.3-.8 0-1.1.3-.3.8-.3 1.1 0l3.3 3.2c.3.3.3.8 0 1.1L5.3 9.7c-.2.2-.4.3-.6.3Z"></path></svg>';
            
            // 关闭/打开文件夹 SVG
            const folderSvgClosed = '<svg aria-hidden="true" focusable="false" class="octicon octicon-file-directory-fill" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#666" stroke-width="2.0" display="inline-block" overflow="visible" style="vertical-align: text-bottom;"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z"></path></svg>';
            const folderSvgOpen = '<svg aria-hidden="true" focusable="false" class="octicon octicon-file-directory-open-fill" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#7eb8da" stroke-width="2.0" display="inline-block" overflow="visible" style="vertical-align: text-bottom;"><path d="M.513 1.513A1.75 1.75 0 0 1 1.75 1h3.5c.55 0 1.07.26 1.4.7l.9 1.2a.25.25 0 0 0 .2.1H13a1 1 0 0 1 1 1v.5H2.75a.75.75 0 0 0 0 1.5h11.978a1 1 0 0 1 .994 1.117L15 13.25A1.75 1.75 0 0 1 13.25 15H1.75A1.75 1.75 0 0 1 0 13.25V2.75c0-.464.184-.91.513-1.237Z"></path></svg>';
            const folderIcon = document.createElement('span');
            folderIcon.className = 'folder-icon';
            folderIcon.innerHTML = folderSvgClosed;
            
            const tagName = document.createElement('span');
            tagName.textContent = tag.name;
            
            tagTitle.appendChild(chevronIcon);
            tagTitle.appendChild(folderIcon);
            tagTitle.appendChild(tagName);
            
            // 创建内容容器（用于存放子标签和文章）
            const tagContent = document.createElement('div');
            tagContent.className = 'tag-content';
            
            // 添加点击事件：展开/收起
            tagTitle.addEventListener('click', function(e) {
                e.stopPropagation(); // 防止事件冒泡
                
                const isExpanded = tagTitle.classList.contains('expanded');
                
                if (isExpanded) {
                    // 收起
                    tagTitle.classList.remove('expanded');
                    tagContent.classList.remove('show');
                    folderIcon.innerHTML = folderSvgClosed;
                } else {
                    // 展开
                    tagTitle.classList.add('expanded');
                    tagContent.classList.add('show');
                    folderIcon.innerHTML = folderSvgOpen;
                }
            });
            
            // 递归渲染子标签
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
        
        structure.articles.forEach(article => {
            const articleItem = document.createElement('div');
            articleItem.className = 'article-item';
            articleItem.textContent = article.name;
            articleItem.dataset.path = article.path;
            
            articleItem.addEventListener('click', function(e) {
                e.stopPropagation(); // 防止事件冒泡
                loadArticle(article.path, article.name);
                
                // 高亮当前文章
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
            tocSidebar.classList.toggle('collapsed');
            articleContainer.classList.toggle('toc-collapsed');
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