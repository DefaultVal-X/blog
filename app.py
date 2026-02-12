from flask import Flask, render_template, jsonify, send_from_directory
import os
import markdown
from pathlib import Path
import json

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

@app.route('/api/structure')
def get_structure():
    """获取整个目录结构"""
    if not os.path.exists(BLOG_CONTENT_DIR):
        os.makedirs(BLOG_CONTENT_DIR)
    
    structure = get_directory_structure(BLOG_CONTENT_DIR)
    return jsonify(structure)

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
        
        return jsonify({
            'title': os.path.splitext(os.path.basename(article_path))[0],
            'content': html_content,
            'raw': content
        })
    except Exception as e:
        return jsonify({'error': f'读取文章失败: {str(e)}'}), 500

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