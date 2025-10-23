// =============================================================================
// | استيراد المكتبات الأساسية (ESM Imports)                                    |
// =============================================================================
// نستورد مكتبة Three.js لإنشاء الرسومات ثلاثية الأبعاد
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.163.0/build/three.module.js';
// نستورد مكتبة Multisynq لإدارة الحالة متعددة اللاعبين
import * as Multisynq from 'https://cdn.jsdelivr.net/npm/@multisynq/client@latest/bundled/multisynq-client.esm.js';

// =============================================================================
// | الفئة المسؤولة عن محاكاة اللعبة (الجانب المنطقي)                             |
// | SharedSimulation: This class runs on a server and manages the game state. |
// =============================================================================
class SharedSimulation {
    constructor() {
        this.cars = {}; // كائن لتخزين بيانات كل السيارات في اللعبة
    }

    // يتم استدعاؤها عندما ينضم لاعب جديد
    onPlayerJoin(player) {
        // ننشئ سيارة جديدة لهذا اللاعب
        this.cars[player.id] = new SimCar(player.id);
    }

    // يتم استدعاؤها عندما يغادر لاعب
    onPlayerLeave(player) {
        // نحذف بيانات سيارة اللاعب الذي غادر
        delete this.cars[player.id];
    }

    // يتم استدعاؤها عندما يرسل اللاعب مدخلات (مثل الضغط على أزرار)
    onPlayerInput(player, input) {
        const car = this.cars[player.id];
        if (car) {
            car.inputs = input; // تحديث مدخلات السيارة
        }
    }

    // يتم استدعاؤها كل إطار (frame) لتحديث حالة اللعبة
    update(dt) {
        for (const carId in this.cars) {
            this.cars[carId].update(dt); // تحديث كل سيارة
        }
    }
}

// =============================================================================
// | فئة السيارة المنطقية (SimCar)                                              |
// | SimCar: Represents a car's state and physics within the simulation.       |
// =============================================================================
class SimCar {
    constructor(id) {
        this.id = id;
        // خصائص السيارة: الموقع، الدوران، السرعة، إلخ.
        this.position = { x: (Math.random() - 0.5) * 20, y: 0, z: (Math.random() - 0.5) * 10 };
        this.quaternion = { x: 0, y: 0, z: 0, w: 1 }; // استخدام Quaternion للدوران
        this.velocity = { x: 0, y: 0, z: 0 };
        this.inputs = { fwd: false, bwd: false, left: false, right: false }; // حالة المدخلات
        
        // لون عشوائي فريد لكل سيارة
        const randomColor = new THREE.Color(Math.random() * 0xffffff);
        this.color = `#${randomColor.getHexString()}`;

        // ثوابت فيزيائية للسيارة
        this.acceleration = 15;
        this.maxSpeed = 20;
        this.turnSpeed = 2.5;
        this.friction = 0.97; // معامل الاحتكاك لإبطاء السيارة
    }

    update(dt) {
        let speed = Math.sqrt(this.velocity.x ** 2 + this.velocity.z ** 2);
        
        // حساب زاوية الدوران الحالية من الـquaternion
        const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(this.quaternion.x, this.quaternion.y, this.quaternion.z, this.quaternion.w), 'YXZ');
        const angle = euler.y;

        // تطبيق الحركة بناءً على المدخلات
        if (this.inputs.fwd && speed < this.maxSpeed) {
            this.velocity.x += Math.sin(angle) * this.acceleration * dt;
            this.velocity.z += Math.cos(angle) * this.acceleration * dt;
        }
        if (this.inputs.bwd && speed < this.maxSpeed) {
            this.velocity.x -= Math.sin(angle) * this.acceleration * dt * 0.7;
            this.velocity.z -= Math.cos(angle) * this.acceleration * dt * 0.7;
        }
        
        // تطبيق الدوران
        if (speed > 0.1) { // لا يمكن الدوران والسيارة واقفة
            const turnDirection = this.inputs.bwd ? -1 : 1;
            if (this.inputs.left) {
                euler.y += this.turnSpeed * dt * turnDirection;
            }
            if (this.inputs.right) {
                euler.y -= this.turnSpeed * dt * turnDirection;
            }
        }
        
        // تحديث الـ quaternion من زاوية أويلر المحدثة
        const newQuaternion = new THREE.Quaternion().setFromEuler(euler);
        this.quaternion.x = newQuaternion.x;
        this.quaternion.y = newQuaternion.y;
        this.quaternion.z = newQuaternion.z;
        this.quaternion.w = newQuaternion.w;

        // تطبيق الاحتكاك
        this.velocity.x *= this.friction;
        this.velocity.z *= this.friction;
        
        // تحديث الموقع
        this.position.x += this.velocity.x * dt;
        this.position.z += this.velocity.z * dt;
    }
}

// =============================================================================
// | الفئة المسؤولة عن العرض (الجانب المرئي)                                      |
// | SimInterface: This class runs in the browser and handles rendering.       |
// =============================================================================
class SimInterface {
    constructor(session) {
        this.session = session;
        this.carViews = {}; // كائن لتخزين المجسمات ثلاثية الأبعاد للسيارات

        this.initScene();     // إعداد المشهد، الكاميرا، العارض
        this.initScenery();   // إضافة الأرضية، الجبال، الأشجار، السحاب
        this.initControls();  // إعداد التحكم (كيبورد + لمس)
        
        // ضبط حجم العارض لملء الشاشة وتحديثه عند تغيير حجم النافذة
        window.addEventListener('resize', () => this.onWindowResize(), false);
    }
    
    // إعداد المشهد الأساسي
    initScene() {
        // Scene
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.Fog(0x87ceeb, 1, 200);

        // Camera
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 5, -10);
        this.camera.lookAt(0, 0, 0);

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x87ceeb); // نفس لون الخلفية في CSS
        this.renderer.shadowMap.enabled = true;
        document.body.appendChild(this.renderer.domElement);

        // Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
        directionalLight.position.set(20, 30, -15);
        directionalLight.castShadow = true;
        directionalLight.shadow.camera.top = 20;
        directionalLight.shadow.camera.bottom = -20;
        directionalLight.shadow.camera.left = -20;
        directionalLight.shadow.camera.right = 20;
        this.scene.add(directionalLight);
    }
    
    // إنشاء عناصر البيئة
    initScenery() {
        // الأرضية
        const groundGeo = new THREE.PlaneGeometry(500, 500);
        const groundMat = new THREE.MeshLambertMaterial({ color: 0x228B22 }); // أخضر
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
        
        // الطريق
        const roadGeo = new THREE.PlaneGeometry(10, 500);
        const roadMat = new THREE.MeshLambertMaterial({ color: 0x333333 }); // أسود
        const road = new THREE.Mesh(roadGeo, roadMat);
        road.rotation.x = -Math.PI / 2;
        road.position.y = 0.01; // فوق الأرضية قليلاً
        road.receiveShadow = true;
        this.scene.add(road);
        
        // إنشاء عناصر تجميلية
        this.createMountains();
        this.createTrees();
        this.createClouds();
    }
    
    createMountains() {
        for (let i = 0; i < 20; i++) {
            const height = Math.random() * 30 + 10;
            const radius = Math.random() * 15 + 5;
            const mountainGeo = new THREE.ConeGeometry(radius, height, 16);
            const mountainMat = new THREE.MeshLambertMaterial({ color: 0x8B4513 }); // بني
            const mountain = new THREE.Mesh(mountainGeo, mountainMat);

            mountain.position.set(
                (Math.random() - 0.5) * 400,
                height / 2 - 0.1,
                (Math.random() - 0.5) * 400
            );
            this.scene.add(mountain);

            // قمة ثلجية للجبال الطويلة
            if (height > 30) {
                const snowGeo = new THREE.ConeGeometry(radius * 0.4, height * 0.3, 16);
                const snowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
                const snow = new THREE.Mesh(snowGeo, snowMat);
                snow.position.y = height - (height*0.3)/2;
                mountain.add(snow);
            }
        }
    }

    createTrees() {
        for (let i = 0; i < 50; i++) {
            const trunkGeo = new THREE.CylinderGeometry(0.3, 0.3, 2, 8);
            const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
            const trunk = new THREE.Mesh(trunkGeo, trunkMat);

            const leavesGeo = new THREE.ConeGeometry(1.5, 4, 8);
            const leavesMat = new THREE.MeshLambertMaterial({ color: 0x006400 });
            const leaves = new THREE.Mesh(leavesGeo, leavesMat);
            leaves.position.y = 3;

            const tree = new THREE.Group();
            tree.add(trunk);
            tree.add(leaves);

            tree.position.set(
                (Math.random() - 0.5) * 150 + 15,
                1,
                (Math.random() - 0.5) * 150
            );
            tree.castShadow = true;
            this.scene.add(tree);
        }
    }

    createClouds() {
        for (let i = 0; i < 30; i++) {
            const cloud = new THREE.Group();
            const sphereGeo = new THREE.SphereGeometry(Math.random() * 5 + 2, 8, 8);
            const sphereMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
            
            for (let j = 0; j < 5; j++) {
                const part = new THREE.Mesh(sphereGeo, sphereMat);
                part.position.set(
                    (Math.random() - 0.5) * 10,
                    (Math.random() - 0.5) * 2,
                    (Math.random() - 0.5) * 5
                );
                cloud.add(part);
            }

            cloud.position.set(
                (Math.random() - 0.5) * 400,
                Math.random() * 20 + 20,
                (Math.random() - 0.5) * 400
            );
            this.scene.add(cloud);
        }
    }

    // إعداد أزرار التحكم
    initControls() {
        this.inputs = { fwd: false, bwd: false, left: false, right: false };

        // أزرار الكيبورد
        document.addEventListener('keydown', (e) => this.handleKey(e.key, true));
        document.addEventListener('keyup', (e) => this.handleKey(e.key, false));

        // أزرار اللمس على الشاشة
        this.setupTouchButton('btn-fwd', 'fwd');
        this.setupTouchButton('btn-bwd', 'bwd');
        this.setupTouchButton('btn-left', 'left');
        this.setupTouchButton('btn-right', 'right');
    }
    
    handleKey(key, isDown) {
        let changed = false;
        switch (key.toLowerCase()) {
            case 'w': case 'arrowup':    this.inputs.fwd = isDown; changed = true; break;
            case 's': case 'arrowdown':  this.inputs.bwd = isDown; changed = true; break;
            case 'a': case 'arrowleft':  this.inputs.left = isDown; changed = true; break;
            case 'd': case 'arrowright': this.inputs.right = isDown; changed = true; break;
        }
        if (changed) {
            // إرسال المدخلات الجديدة للسيرفر
            this.session.send(this.inputs);
        }
    }
    
    setupTouchButton(elementId, inputKey) {
        const button = document.getElementById(elementId);
        const setInput = (isDown) => {
            this.inputs[inputKey] = isDown;
            this.session.send(this.inputs);
        };

        // استخدام pointer events لتدعم اللمس والفأرة معاً
        button.addEventListener('pointerdown', (e) => { e.preventDefault(); setInput(true); }, false);
        button.addEventListener('pointerup', (e) => { e.preventDefault(); setInput(false); }, false);
        button.addEventListener('pointerleave', (e) => { e.preventDefault(); setInput(false); }, false); // عند خروج المؤشر من الزر
    }
    
    // إنشاء مجسم ثلاثي الأبعاد لسيارة جديدة
    createCarView(carData) {
        const carGroup = new THREE.Group();
        const carColor = new THREE.Color(carData.color);

        // Body
        const bodyGeo = new THREE.BoxGeometry(2, 0.8, 4);
        const bodyMat = new THREE.MeshLambertMaterial({ color: carColor });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.castShadow = true;
        carGroup.add(body);

        // Cabin
        const cabinGeo = new THREE.BoxGeometry(1.6, 0.7, 2);
        const cabinMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
        const cabin = new THREE.Mesh(cabinGeo, cabinMat);
        cabin.position.y = 0.75;
        cabin.position.z = -0.5;
        carGroup.add(cabin);
        
        // Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.2, 16);
        const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
        const wheels = [
            { x: -1, z: 1.2 }, { x: 1, z: 1.2 },
            { x: -1, z: -1.2 }, { x: 1, z: -1.2 }
        ].map(pos => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(pos.x, -0.4, pos.z);
            carGroup.add(wheel);
            return wheel;
        });

        carGroup.position.y = 0.8; // رفع السيارة فوق الأرض
        this.scene.add(carGroup);
        return carGroup;
    }
    
    // دالة التحديث الرئيسية التي يتم استدعاؤها في كل إطار
    update() {
        const simState = this.session.state; // الحصول على حالة اللعبة من Multisynq
        if (!simState) return;
        
        const localPlayerId = this.session.player.id;
        
        // مزامنة السيارات: إنشاء، تحديث، حذف
        for (const carId in simState.cars) {
            const carData = simState.cars[carId];
            if (!this.carViews[carId]) {
                // إذا كانت السيارة غير موجودة في المشهد، أنشئها
                this.carViews[carId] = this.createCarView(carData);
            }
            
            // تحديث موقع ودوران السيارة في المشهد
            const carView = this.carViews[carId];
            carView.position.set(carData.position.x, carView.position.y, carData.position.z);
            carView.quaternion.set(carData.quaternion.x, carData.quaternion.y, carData.quaternion.z, carData.quaternion.w);
        }
        
        // حذف السيارات للاعبين الذين غادروا
        for (const carId in this.carViews) {
            if (!simState.cars[carId]) {
                this.scene.remove(this.carViews[carId]);
                delete this.carViews[carId];
            }
        }

        // تحديث الكاميرا لتتبع سيارة اللاعب المحلي
        const localCarView = this.carViews[localPlayerId];
        if (localCarView) {
            const cameraOffset = new THREE.Vector3(0, 5, -10); // خلف وفوق السيارة
            cameraOffset.applyQuaternion(localCarView.quaternion); // دوران الكاميرا مع السيارة
            const cameraTarget = localCarView.position.clone().add(cameraOffset);
            
            // تحديث سلس لموقع الكاميرا
            this.camera.position.lerp(cameraTarget, 0.1);
            this.camera.lookAt(localCarView.position);
        }

        // عرض المشهد
        this.renderer.render(this.scene, this.camera);
    }
    
    // دالة لتحديث حجم العارض عند تغيير حجم النافذة
    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
}

// =============================================================================
// | نقطة الدخول الرئيسية وبدء جلسة اللعبة                                       |
// | Main entry point to join the Multisynq session.                           |
// =============================================================================

console.log("Connecting to Multisynq session...");

Multisynq.Session.join({
    // هام جداً: استبدل "YOUR_API_KEY_HERE" بمفتاح API الخاص بك من موقع multisynq.io
    // IMPORTANT: Replace "YOUR_API_KEY_HERE" with your actual API key from multisynq.io
    apiKey: "2xiH8qpR2oNJNykgOoHdfrdDBRRNIxFjJ3vG7KKHeH", 
    
    // اسم الجلسة، استخدام رابط الصفحة يضمن أن اللاعبين في نفس الصفحة ينضمون لنفس الجلسة
    name: location.origin + location.pathname, 
    password: "none", // كلمة مرور للجلسة، "none" تعني جلسة عامة
    
    model: SharedSimulation, // الفئة المسؤولة عن منطق اللعبة
    view: SimInterface,      // الفئة المسؤولة عن عرض اللعبة
    
    debug: ["writes"] // عرض رسائل تصحيح الأخطاء في الكونسول
}).then(app => {
    // app.view هو نسخة من SimInterface
    const view = app.view || app;
    
    // حلقة اللعبة الرئيسية (Game Loop)
    const loop = () => {
        view.update(); // استدعاء دالة التحديث في كل إطار
        requestAnimationFrame(loop); // طلب الإطار التالي
    };
    
    // بدء حلقة اللعبة
    loop();
    
}).catch(err => {
    // التعامل مع الأخطاء، مثل مفتاح API غير صالح
    console.error("Failed to join session:", err);
    alert("Could not connect to the game session. Please check the API key and your internet connection.");
});