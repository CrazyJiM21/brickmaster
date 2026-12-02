/*
 * Blueprints. Each set is a list of 1x1 voxels { x, y, z, c } built with the helpers below.
 * The game never shows voxels directly: Pieces.split() cuts every blueprint into Lego pieces.
 * Copied unchanged from the original game, brickmaster-old.html.
 */
function layer(y, xStart, xEnd, zStart, zEnd, color) {
    let b = [];
    for(let x=xStart; x<=xEnd; x++) for(let z=zStart; z<=zEnd; z++) b.push({x, y, z, c: color});
    return b;
}

function patternLayer(y, xStart, xEnd, zStart, zEnd, patternFn) {
    let b = [];
    for(let x=xStart; x<=xEnd; x++) 
        for(let z=zStart; z<=zEnd; z++) {
            let color = patternFn(x, z);
            if(color) b.push({x, y, z, c: color});
        }
    return b;
}

function checkerboard(y, xStart, xEnd, zStart, zEnd, color1, color2) {
    return patternLayer(y, xStart, xEnd, zStart, zEnd, (x,z) => 
        (x+z) % 2 === 0 ? color1 : color2);
}

function gradientLayer(y, xStart, xEnd, zStart, zEnd, colors) {
    return patternLayer(y, xStart, xEnd, zStart, zEnd, (x,z) => {
        const range = xEnd - xStart;
        if (range === 0) return colors[0];
        const t = (x - xStart) / range;
        return colors[Math.floor(t * (colors.length-1))];
    });
}

function circle(y, cx, cz, r, color, fill=false) {
    let b = [];
    for(let x=cx-r; x<=cx+r; x++)
        for(let z=cz-r; z<=cz+r; z++) {
            const d = Math.sqrt((x-cx)**2 + (z-cz)**2);
            if(fill ? d <= r : Math.abs(d - r) < 0.5)
                b.push({x, y, z, c: color});
        }
    return b;
}

function stripes(y, xStart, xEnd, zStart, zEnd, color1, color2, direction='x') {
    return patternLayer(y, xStart, xEnd, zStart, zEnd, (x,z) => 
        (direction === 'x' ? x : z) % 2 === 0 ? color1 : color2);
}

function points(y, pointsArray, color) {
    let b = [];
    for(let point of pointsArray) {
        b.push({x: point[0], y: y, z: point[1], c: color});
    }
    return b;
}

function cells(color, list) {
    return list.map(([x, y, z]) => ({x, y, z, c: color}));
}

function solid(x0, x1, z0, z1, y0, y1, color) {
    let b = [];
    for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
            for (let z = z0; z <= z1; z++)
                b.push({x, y, z, c: color});
    return b;
}

function column(x, z, y0, y1, color) {
    return solid(x, x, z, z, y0, y1, color);
}

const SCHEMES = {
    'easy': [
        { id: 'ne-rocket', isNew: true, icon: '🚀', name: 'Rocket', blocks: [
            ...cells('#3b82f6', [[0,2,0]]),
            ...cells('#ef4444', [[0,4,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]),
            ...cells('#ffffff', [[0,0,0],[0,1,0],[0,3,0]])
        ]},
        { id: 'ne-tulip', isNew: true, icon: '🌷', name: 'Tulip', blocks: [
            ...cells('#fbbf24', [[0,4,0]]),
            ...cells('#ec4899', [[0,3,0],[-1,3,0],[1,3,0],[0,3,-1],[0,3,1]]),
            ...cells('#15803d', [[1,1,0],[1,1,1]]),
            ...column(0,0,0,2,'#16a34a')
        ]},
        { id: 'ne-cactus', isNew: true, icon: '🌵', name: 'Cactus', blocks: [
            ...cells('#ec4899', [[0,4,0]]),
            ...cells('#16a34a', [[1,3,0],[1,2,0],[-1,2,0]]),
            ...column(0,0,0,3,'#16a34a'),
            ...cells('#eab308', [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]])
        ]},
        { id: 'ne-duck', isNew: true, icon: '🦆', name: 'Duck', blocks: [
            ...cells('#f97316', [[3,2,0]]),
            ...cells('#f59e0b', [[1,0,1]]),
            ...cells('#eab308', [
                [0,0,0],[1,0,0],[2,0,0],[0,0,1],[2,0,1],
                [0,1,0],[2,1,0],[2,1,1],[2,2,0],[2,2,1]
            ])
        ]},
        { id: 'ne-pine', isNew: true, icon: '🌲', name: 'Pine', blocks: [
            ...cells('#eab308', [[0,5,0]]),
            ...cells('#22c55e', [[0,4,0]]),
            ...cells('#16a34a', [[0,3,0],[-1,3,0],[1,3,0],[0,3,-1],[0,3,1]]),
            ...cells('#15803d', [[0,2,0],[-1,2,0],[1,2,0],[0,2,-1],[0,2,1]]),
            ...column(0,0,0,1,'#78350f')
        ]},
        { id: 'ne-heart', isNew: true, icon: '❤️', name: 'Heart', blocks: [
            ...cells('#dc2626', [
                [0,0,0],
                [-1,1,0],[0,1,0],[1,1,0],
                [-2,2,0],[-1,2,0],[0,2,0],[1,2,0],[2,2,0],
                [-2,3,0],[-1,3,0],[0,3,0],[1,3,0],[2,3,0],
                [-1,4,0],[1,4,0]
            ])
        ]},
        { id: 'ne-snowman', isNew: true, icon: '⛄', name: 'Snowman', blocks: [
            ...cells('#f97316', [[0,3,1]]),
            ...cells('#1f2937', [[0,5,0],[-1,4,0],[0,4,0],[1,4,0],[0,0,1]]),
            ...cells('#dc2626', [[1,1,0],[-1,1,0]]),
            ...cells('#ffffff', [
                [0,0,0],[-1,0,0],[1,0,0],[0,0,-1],
                [0,1,0],[0,1,1],[0,1,-1],
                [0,2,0],[0,3,0]
            ])
        ]},
        { id: 'ne-gift', isNew: true, icon: '🎁', name: 'Gift', blocks: [
            ...cells('#fbbf24', [[0,2,0]]),
            ...patternLayer(0,-1,1,-1,1,(x,z) => (x===0 || z===0) ? '#fbbf24' : '#dc2626'),
            ...patternLayer(1,-1,1,-1,1,(x,z) => (x===0 || z===0) ? '#fbbf24' : '#dc2626')
        ]},
        { id: 'ne-cottage', isNew: true, icon: '🏠', name: 'Cottage', blocks: [
            ...cells('#06b6d4', [[-1,1,1],[1,1,1]]),
            ...cells('#78350f', [[0,1,1]]),
            ...column(1,0,2,3,'#4b5563'),
            ...solid(-1,1,0,1,0,0,'#b45309'),
            ...solid(-1,1,0,1,1,1,'#9ca3af'),
            ...solid(-1,1,0,1,2,2,'#dc2626')
        ]},
    ],
    'medium': [
        { id: 'nm-lighthouse', isNew: true, icon: '🗼', name: 'Lighthouse', blocks: [
            ...cells('#1f2937', [[0,0,1]]),
            ...cells('#fbbf24', [[0,6,0]]),
            ...cells('#f59e0b', [[1,6,0],[-1,6,0],[0,6,1],[0,6,-1]]),
            ...column(0,0,7,7,'#dc2626'),
            ...column(0,0,2,2,'#ffffff'),
            ...column(0,0,3,3,'#dc2626'),
            ...column(0,0,4,4,'#ffffff'),
            ...column(0,0,5,5,'#dc2626'),
            ...solid(-1,1,-1,1,0,0,'#ffffff'),
            ...solid(-1,1,-1,1,1,1,'#dc2626')
        ]},
        { id: 'nm-windmill', isNew: true, icon: '🌀', name: 'Windmill', blocks: [
            ...cells('#ffffff', [[0,1,0],[0,2,0],[0,3,0],[0,4,0],[0,5,0]]),
            ...cells('#fbbf24', [[1,5,0],[2,5,0],[-1,5,0],[-2,5,0]]),
            ...cells('#f59e0b', [[0,5,1],[0,5,2],[0,5,-1],[0,5,-2]]),
            ...column(0,0,6,6,'#dc2626'),
            ...cells('#78350f', [[0,0,1]]),
            ...solid(-2,2,-1,1,0,0,'#9ca3af')
        ]},
        { id: 'nm-car', isNew: true, icon: '🚗', name: 'Car', blocks: [
            ...cells('#fbbf24', [[3,0,-1],[3,0,1]]),
            ...cells('#111827', [[-2,0,-1],[-2,0,1],[2,0,-1],[2,0,1]]),
            ...solid(-2,0,-1,1,1,1,'#3b82f6'),
            ...solid(-3,3,-1,1,0,0,'#dc2626')
        ]},
        { id: 'nm-robot', isNew: true, icon: '🤖', name: 'Robot', blocks: [
            ...column(0,0,7,7,'#ef4444'),
            ...column(0,0,6,6,'#fbbf24'),
            ...column(0,0,5,5,'#06b6d4'),
            ...cells('#9ca3af', [[-2,3,0],[2,3,0]]),
            ...cells('#06b6d4', [[0,4,1]]),
            ...solid(-1,1,-1,1,3,4,'#2563eb'),
            ...cells('#111827', [[-1,0,0],[1,0,0]]),
            ...column(-1,0,1,2,'#4b5563'),
            ...column(1,0,1,2,'#4b5563'),
            ...cells('#4b5563', [[0,2,0]])
        ]},
        { id: 'nm-cake', isNew: true, icon: '🎂', name: 'Cake', blocks: [
            ...cells('#f97316', [[1,4,0]]),
            ...cells('#fbbf24', [[1,3,0]]),
            ...cells('#dc2626', [[0,3,0]]),
            ...cells('#3b82f6', [[1,2,1]]),
            ...cells('#eab308', [[-1,2,-1]]),
            ...cells('#22c55e', [[-1,2,1]]),
            ...cells('#a855f7', [[1,2,-1]]),
            ...solid(-1,1,-1,1,2,2,'#ffffff'),
            ...solid(-1,1,-1,1,1,1,'#ec4899'),
            ...solid(-1,1,-1,1,0,0,'#78350f')
        ]},
        { id: 'nm-house', isNew: true, icon: '🏡', name: 'House', blocks: [
            ...cells('#06b6d4', [[-1,1,1],[1,1,1]]),
            ...cells('#78350f', [[0,1,1]]),
            ...column(1,-1,2,3,'#4b5563'),
            ...solid(-1,1,-1,1,0,0,'#b45309'),
            ...solid(-1,1,-1,1,1,1,'#9ca3af'),
            ...solid(-1,1,-1,1,2,2,'#dc2626'),
            ...solid(-1,1,0,0,3,3,'#ef4444')
        ]},
        { id: 'nm-oak', isNew: true, icon: '🌳', name: 'Oak', blocks: [
            ...cells('#ef4444', [[1,4,0],[-1,4,1]]),
            ...cells('#eab308', [[0,4,-1]]),
            ...column(0,0,5,5,'#22c55e'),
            ...column(0,0,0,3,'#78350f'),
            ...patternLayer(3,-2,2,-2,2,(x,z) => (Math.abs(x)===2 && Math.abs(z)===2) ? null : ((x + z) % 2 === 0 ? '#15803d' : '#16a34a')),
            ...solid(-1,1,-1,1,4,4,'#16a34a')
        ]},
        { id: 'nm-train', isNew: true, icon: '🚂', name: 'Train', blocks: [
            ...cells('#fbbf24', [[3,1,-1],[3,1,1]]),
            ...column(3,0,2,3,'#1f2937'),
            ...solid(-2,0,-1,1,2,2,'#1e40af'),
            ...solid(-2,3,-1,1,1,1,'#dc2626'),
            ...cells('#111827', [[-1,0,-1],[-1,0,1],[2,0,-1],[2,0,1]]),
            ...solid(-2,3,-1,1,0,0,'#374151')
        ]},
    ],
    'hard': [
        { id: 'nh-bridge', isNew: true, icon: '🌉', name: 'Bridge', blocks: [
            ...solid(-5,-5,-1,1,6,6,'#fbbf24'),
            ...solid(5,5,-1,1,6,6,'#fbbf24'),
            ...solid(-5,-5,-1,1,1,5,'#4b5563'),
            ...solid(5,5,-1,1,1,5,'#4b5563'),
            ...solid(-5,5,-1,-1,1,1,'#9ca3af'),
            ...solid(-5,5,1,1,1,1,'#9ca3af'),
            ...solid(-5,5,0,0,0,0,'#b45309'),
            ...solid(-5,5,-1,1,0,0,'#6b7280')
        ]},
        { id: 'nh-keep', isNew: true, icon: '🏰', name: 'Keep', blocks: [
            ...cells('#dc2626', [[0,6,0]]),
            ...cells('#fbbf24', [[-2,6,-2],[-2,6,2],[2,6,-2],[2,6,2]]),
            ...cells('#78350f', [[0,1,2]]),
            ...cells('#06b6d4', [[-2,2,0],[2,2,0]]),
            ...column(0,0,1,5,'#9ca3af'),
            ...column(-2,-2,3,5,'#4b5563'),
            ...column(-2,2,3,5,'#4b5563'),
            ...column(2,-2,3,5,'#4b5563'),
            ...column(2,2,3,5,'#4b5563'),
            ...patternLayer(1,-2,2,-2,2,(x,z) => (Math.abs(x)===2 || Math.abs(z)===2) ? '#6b7280' : null),
            ...patternLayer(2,-2,2,-2,2,(x,z) => (Math.abs(x)===2 || Math.abs(z)===2) ? '#6b7280' : null),
            ...patternLayer(0,-2,2,-2,2,(x,z) => (Math.abs(x)===2 || Math.abs(z)===2) ? '#9ca3af' : '#16a34a')
        ]},
        { id: 'nh-starship', isNew: true, icon: '🚀', name: 'Starship', blocks: [
            ...cells('#f97316', [[0,0,0]]),
            ...cells('#06b6d4', [[1,6,0],[-1,6,0],[0,6,1],[0,6,-1]]),
            ...cells('#dc2626', [[2,1,0],[-2,1,0],[0,1,2],[0,1,-2],[2,2,0],[-2,2,0],[0,2,2],[0,2,-2]]),
            ...solid(-1,1,-1,1,0,1,'#1f2937'),
            ...solid(-1,1,-1,1,2,2,'#dc2626'),
            ...solid(-1,1,-1,1,3,3,'#ffffff'),
            ...solid(-1,1,-1,1,4,4,'#dc2626'),
            ...solid(-1,1,-1,1,5,5,'#ffffff'),
            ...solid(-1,1,-1,1,6,6,'#ffffff'),
            ...solid(-1,1,-1,1,7,7,'#ef4444'),
            ...column(0,0,8,8,'#fbbf24')
        ]},
        { id: 'nh-chapel', isNew: true, icon: '⛪', name: 'Chapel', blocks: [
            ...cells('#ffffff', [[-1,7,-3],[0,7,-3],[1,7,-3],[0,8,-3]]),
            ...column(0,-3,4,6,'#fbbf24'),
            ...cells('#78350f', [[0,1,3]]),
            ...cells('#06b6d4', [[-1,1,0],[1,1,0],[0,2,-3]]),
            ...solid(-1,1,-3,3,3,3,'#dc2626'),
            ...patternLayer(1,-1,1,-3,3,(x,z) => (x===0 && z>-3 && z<3) ? null : '#9ca3af'),
            ...patternLayer(2,-1,1,-3,3,(x,z) => (x===0 && z>-3 && z<3) ? null : '#9ca3af'),
            ...solid(-1,1,-3,3,0,0,'#9ca3af')
        ]},
        { id: 'nh-pyramid', isNew: true, icon: '🔺', name: 'Pyramid', blocks: [
            ...cells('#1f2937', [[0,0,3],[0,1,2]]),
            ...solid(-3,3,-3,3,0,0,'#b45309'),
            ...solid(-2,2,-2,2,1,1,'#eab308'),
            ...solid(-1,1,-1,1,2,2,'#fbbf24'),
            ...column(0,0,3,4,'#f59e0b')
        ]},
        { id: 'nh-pagoda', isNew: true, icon: '🏯', name: 'Pagoda', blocks: [
            ...cells('#78350f', [[0,1,1]]),
            ...column(0,0,6,7,'#fbbf24'),
            ...column(0,0,8,8,'#eab308'),
            ...solid(-1,1,-1,1,1,1,'#fbbf24'),
            ...solid(-2,2,-2,2,2,2,'#dc2626'),
            ...solid(-1,1,-1,1,3,3,'#fbbf24'),
            ...solid(-1,1,-1,1,4,4,'#f59e0b'),
            ...solid(-2,2,-2,2,5,5,'#dc2626'),
            ...solid(-2,2,-2,2,0,0,'#9ca3af')
        ]},
    ]
};
