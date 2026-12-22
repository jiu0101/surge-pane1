// Sub-Store 手动同步
// 请求本地 Sub-Store 后端，同步 surge 配置到 Gist
// 用法：Surge 定时任务里找到「Sub-Store 同步」点“运行”，立刻同步一次
// 也可按模块里的定时自动跑；成功/失败都会弹通知
// 前提：Sub-Store 模块已安装并开启（sub.store 走本地后端）

const ARTIFACT_NAME = 'surge';
const SYNC_API = 'https://sub.store/api/sync/artifact/' + ARTIFACT_NAME;

$httpClient.get({ url: SYNC_API, timeout: 180 }, function (error, response, data) {
  if (error) {
    $notification.post('Sub-Store 同步失败', '请求出错', String(error).slice(0, 200));
    $done();
    return;
  }
  if (response.status === 200) {
    $notification.post('Sub-Store 同步成功', 'surge 配置已同步到 Gist', '可以去 Surge 里更新 all 组了');
  } else {
    $notification.post('Sub-Store 同步失败', 'HTTP ' + response.status, String(data || '').slice(0, 200));
  }
  $done();
});
