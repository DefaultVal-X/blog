from flask import Flask, render_template, jsonify, send_from_directory
import os
import re
import markdown
from pathlib import Path
from urllib.parse import quote
import json
import mimetypes

mimetypes.add_type('image/svg+xml', '.svg')

app = Flask(__name__)

# 配置
BLOG_CONTENT_DIR = os.path.join(os.path.dirname(__file__), 'content')
ALLOWED_EXTENSIONS = {'.md', '.markdown'}

def get_directory_structure(path):
    """递归获取目录结构，返回标签和文章"""
    structure = {
        'tags': [],
        'articles': []
    }
    
    try:
        items = sorted(os.listdir(path))
        
        for item in items:
            item_path = os.path.join(path, item)
            
            # 忽略隐藏文件
            if item.startswith('.'):
                continue
            # 忽略 asset 目录，不在前端侧栏显示
            if os.path.isdir(item_path) and item.lower() == 'asset':
                continue

            if os.path.isdir(item_path):
                # 目录作为标签
                tag_info = {
                    'name': item,
                    'path': os.path.relpath(item_path, BLOG_CONTENT_DIR),
                    'children': get_directory_structure(item_path)
                }
                structure['tags'].append(tag_info)
            elif os.path.isfile(item_path):
                # 检查是否是 Markdown 文件
                file_ext = os.path.splitext(item)[1].lower()
                if file_ext in ALLOWED_EXTENSIONS:
                    article_info = {
                        'name': os.path.splitext(item)[0],
                        'filename': item,
                        'path': os.path.relpath(item_path, BLOG_CONTENT_DIR)
                    }
                    structure['articles'].append(article_info)
    except Exception as e:
        print(f"Error reading directory {path}: {e}")
    
    return structure

@app.route('/')
def index():
    """主页"""
    return render_template('index.html')

@app.route('/article/<path:article_path>')
def article_page(article_path):
    """文章页（前端路由，仍返回首页由 JS 根据 URL 加载对应文章）"""
    return render_template('index.html')

@app.route('/api/structure')
def get_structure():
    """获取整个目录结构"""
    if not os.path.exists(BLOG_CONTENT_DIR):
        os.makedirs(BLOG_CONTENT_DIR)
    
    structure = get_directory_structure(BLOG_CONTENT_DIR)
    return jsonify(structure)

def rewrite_article_image_src(html_content, article_path):
    """
    自动把文章中的相对路径图片 / svg / html
    重写为 /api/asset/ 绝对路径
    """

    article_dir = os.path.dirname(article_path)

    if article_dir:
        prefix = article_dir.replace('\\', '/') + '/'
    else:
        prefix = ''

    def replace_src(match):

        pre = match.group(1)
        src = match.group(2).strip()
        suf = match.group(3)

        # 已经是绝对路径 / 网络路径 → 不处理
        if src.startswith(('http://', 'https://', '/')):
            return match.group(0)

        # 拼真实路径
        rel = (prefix + src).replace('\\', '/').lstrip('/')

        # 统一走 api/asset
        new_src = '/api/asset/' + quote(rel, safe="/")

        return f'{pre}{new_src}{suf}'

    return re.sub(
        r'(<img\s+[^>]*?\ssrc=["\'])([^"\']+)(["\'][^>]*?>)',
        replace_src,
        html_content,
        flags=re.IGNORECASE,
    )

@app.route('/api/article/<path:article_path>')
def get_article(article_path):
    """获取文章内容"""
    file_path = os.path.join(BLOG_CONTENT_DIR, article_path)
    
    # 安全检查：确保路径在 content 目录内
    real_path = os.path.realpath(file_path)
    real_content_dir = os.path.realpath(BLOG_CONTENT_DIR)
    
    if not real_path.startswith(real_content_dir):
        return jsonify({'error': '非法路径'}), 403
    
    if not os.path.exists(file_path):
        return jsonify({'error': '文章不存在'}), 404
    
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        # 转换 Markdown 为 HTML
        html_content = markdown.markdown(
            content,
            extensions=[
                'fenced_code',
                'codehilite',
                'tables',
                'toc',
                'nl2br'
            ]
        )
        html_content = rewrite_article_image_src(html_content, article_path)
        
        return jsonify({
            'title': os.path.splitext(os.path.basename(article_path))[0],
            'content': html_content,
            'raw': content
        })
    except Exception as e:
        return jsonify({'error': f'读取文章失败: {str(e)}'}), 500

@app.route('/api/asset/<path:asset_path>')
def get_asset(asset_path):
    """提供 content 目录下的静态资源（如文章内图片）"""
    file_path = os.path.join(BLOG_CONTENT_DIR, asset_path)
    real_path = os.path.realpath(file_path)
    real_content_dir = os.path.realpath(BLOG_CONTENT_DIR)
    if not real_path.startswith(real_content_dir) or not os.path.isfile(real_path):
        return jsonify({'error': '资源不存在'}), 404
    return send_from_directory(BLOG_CONTENT_DIR, asset_path)

@app.route('/static/<path:filename>')
def custom_static(filename):
    """提供静态文件"""
    return send_from_directory('static', filename)

if __name__ == '__main__':
    # 创建必要的目录
    os.makedirs(BLOG_CONTENT_DIR, exist_ok=True)
    os.makedirs('static', exist_ok=True)
    os.makedirs('templates', exist_ok=True)
    
    app.run(debug=True, host='0.0.0.0', port=5000)