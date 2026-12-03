/* R∞MBTI 恶搞版 · 网页平台能力封装层
 * 替代小红书 game-xhs.js：纯浏览器环境
 * - 存储：localStorage（同步、可靠）
 * - 保存图片：浏览器下载（a[download]）
 * - 无分享/赞赏/排行榜等平台特有能力
 */

const XHS = (function () {
  function isInXhs() {
    return false; // 网页环境永远不是小红书容器
  }

  // ---------- 本地存储（仅 localStorage） ----------
  function storageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return Promise.resolve(true);
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function storageGet(key, defaultValue) {
    try {
      const v = localStorage.getItem(key);
      if (v === null) return Promise.resolve(defaultValue);
      try { return Promise.resolve(JSON.parse(v)); } catch (e) { return Promise.resolve(v); }
    } catch (e) {
      return Promise.resolve(defaultValue);
    }
  }

  // ---------- 保存图片：浏览器下载 ----------
  // imageDataUrl: data:uri，触发浏览器下载为 PNG
  function saveImageToPhotosAlbum(imageDataUrl) {
    return new Promise((resolve, reject) => {
      try {
        const a = document.createElement('a');
        a.href = imageDataUrl;
        a.download = 'RooMBTI-' + Date.now() + '.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        resolve({ saved: true });
      } catch (e) {
        reject({ errCode: 'DOWNLOAD_FAIL', errMsg: String(e) });
      }
    });
  }

  // 网页环境无以下平台能力，一律返回"不可用"或空
  return {
    isInXhs,
    followAuthor: () => Promise.resolve(null),
    getFollowStatus: () => Promise.resolve(null),
    submitScore: () => Promise.resolve(null),
    getRankList: () => Promise.resolve(null),
    getRankListWithBackoff: () => Promise.resolve(null),
    getMyRank: () => Promise.resolve(null),
    share: () => Promise.resolve(null),
    postNote: () => Promise.reject({ errCode: 'NO_XHS', errMsg: 'web' }),
    postComment: () => Promise.reject({ errCode: 'NO_XHS', errMsg: 'web' }),
    hasComment: () => false,
    rewardAuthor: () => Promise.reject({ errCode: 'NO_XHS', errMsg: 'web' }),
    hasReward: () => false,
    saveImageToPhotosAlbum,
    vibrateShort: () => Promise.resolve(null),
    vibrateLong: () => Promise.resolve(null),
    storageGet,
    storageSet,
  };
})();
