const canvas = document.getElementById('swissCanvas');
const ctx = canvas.getContext('2d');
let mouseX = 0, mouseY = 0;

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(17, 17, 17, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, mouseY); ctx.lineTo(canvas.width, mouseY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mouseX, 0); ctx.lineTo(mouseX, canvas.height);
    ctx.stroke();
    requestAnimationFrame(draw);
}
draw();

const items = document.querySelectorAll('.project-item');
const preview = document.getElementById('project-preview');
let curX = 0, curY = 0, tgtX = 0, tgtY = 0;

function movePreview() {
    curX += (tgtX - curX) * 0.1;
    curY += (tgtY - curY) * 0.1;
    preview.style.left = `${curX}px`;
    preview.style.top = `${curY}px`;
    requestAnimationFrame(movePreview);
}
movePreview();

items.forEach(item => {
    item.addEventListener('mouseenter', () => {
        preview.style.backgroundImage = `url(${item.dataset.image})`;
        preview.classList.add('active');
    });
    item.addEventListener('mousemove', (e) => {
        tgtX = e.clientX + 20;
        tgtY = e.clientY + 20;
    });
    item.addEventListener('mouseleave', () => preview.classList.remove('active'));
});