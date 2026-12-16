# 三维模型复用指南

[浏览可下载模型](https://zzugbb.github.io/Goldfleck/?asset=glb) · [作品索引](../designs/README.md) · [素材与授权](../ASSETS.md)

## 选择文件

在目录中按形态、动画和网格规模筛选，点击卡片上的下载摘要进入作品下载区。多个筛选条件同时作用于同一份文件。网格规模只反映几何复杂度，实际帧率还受材质、灯光和设备影响。

| 需要什么 | 选择示例 |
| --- | --- |
| 完整场景 | [风液机房](../designs/hybrid-room/README.md#模型复用)的整房 GLB 包含机柜、设备与管线。 |
| 独立设备 | [机房精密空调](../designs/precision-ac/README.md#米制-glb)的 `precision-ac.glb` 包含整机、滤芯检修和叶轮动画。 |
| 零部件 | [离心风机](https://zzugbb.github.io/Goldfleck/designs/precision-ac/#glb-ec-fan)（`ec-fan.glb`）含叶轮动画，可单独放入其他设备。 |

下载的模型通常不含网页上的选中高亮、尺寸线和交互控件。需要内嵌动画时，在「动画状态」中选择「含动画」，再对照作品说明选择具体文件。

## 核对尺寸与方向

先查作品说明中的单位、原点、正面方向和节点名称。尺寸表可能使用毫米，装配到米制场景时要除以 1000。

例如，离心风机以底板中心为基准。在整机坐标系中，装配点 `(−75, 1290, −62) mm` 对应 `(−0.075, 1.29, −0.062) m`。若已加载整机，直接使用其中的 `Fan` 节点即可，避免重复放置。

## 在 Three.js 中加载

在已安装 `three` 的浏览器项目中，将 `ec-fan.glb` 放在可通过 HTTP 访问的位置。以下函数接收现有场景和文件地址，返回动画更新函数。

```js
import { AnimationMixer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export async function addFan(scene, url) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene: fan, animations } = await loader.loadAsync(url)
  scene.add(fan)

  const mixer = new AnimationMixer(fan)
  const clip = animations.find(item => item.name === 'ImpellerStudy')
  if (clip) mixer.clipAction(clip).play()
  return deltaSeconds => mixer.update(deltaSeconds)
}
```

初始化时调用 `const updateFan = await addFan(scene, './ec-fan.glb')`。在已有渲染循环中，每帧绘制前调用 `updateFan(deltaSeconds)`，传入距上一帧的秒数。替换为其他模型时，先查看 `animations` 中的片段名。静态文件只需加载并添加到场景。

## 导入兼容性

文件的 `extensionsRequired` 列出导入器必须支持的扩展。同一作品的不同文件可能有不同要求。

| 扩展 | 用途与处理 |
| --- | --- |
| `EXT_meshopt_compression` | 几何压缩。使用上面的解码器，或按下方命令生成解压副本。 |
| `EXT_mesh_gpu_instancing` | 多个构件共用几何。若重复的叶片、紧固件或植被缺失，请检查导入器是否支持实例化。 |
| `KHR_texture_transform` | 控制贴图的缩放、偏移与旋转。纹理比例异常时请检查此扩展。 |

### 解压 Meshopt

使用 Node.js 24，在碎金仓库根目录运行 `npm ci` 安装依赖。以下命令以仓库内的风机为例，第二个路径指定新文件，保留原件。

```bash
node scripts/meshopt-glb.mjs unpack designs/precision-ac/ec-fan.glb ec-fan-unpacked.glb
```

[解压脚本](../scripts/meshopt-glb.mjs)只移除 Meshopt 压缩。风机的解压副本仍需支持实例化。处理自己下载的文件时，替换输入和输出路径，省略输出路径会原地修改压缩文件。

## 复用与再发布

只使用现成 GLB 时无需重新建模。若需调整几何，按对应作品的生成说明操作。部分作品还需 Blender 或 Python，具体依赖见各自说明。

再发布前，核对[素材与授权](../ASSETS.md)及作品中的署名说明。组合场景可能同时包含原创构件和第三方模型，单独提取构件时也要核对来源。
