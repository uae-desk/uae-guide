/* UAE Tools Desk — contact form
   Builds a prefilled public issue on the site's tracker. Nothing is sent anywhere until the visitor submits on GitHub. */
(function () {
  'use strict';

  var form = document.getElementById('contact-form');
  if (!form) { return; }

  var REPO = 'https://github.com/uae-desk/uae-tools/issues/new';
  var status = document.getElementById('form-status');

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var topic = document.getElementById('topic').value;
    var page = document.getElementById('page').value.trim();
    var message = document.getElementById('message').value.trim();

    if (message.length < 10) {
      status.textContent = '내용을 한두 문장 이상으로 적어 주세요.';
      return;
    }

    var labels = {
      rate: 'out-of-date rate',
      calc: 'calculation',
      tool: 'tool request',
      broken: 'broken link',
      other: 'general'
    };
    var titles = {
      rate: 'Rate check: ',
      calc: 'Calculation check: ',
      tool: 'Tool request: ',
      broken: 'Broken page: ',
      other: 'Message: '
    };

    var subject = titles[topic] || 'Message: ';
    subject += page ? page : (message.split('\n')[0].slice(0, 60));

    var body = message + '\n\n---\n' +
      'Topic: ' + (labels[topic] || 'general') + '\n' +
      (page ? 'Page: ' + page + '\n' : '') +
      'Sent from: uae-desk.com/tools/contact.html\n';

    var url = REPO + '?title=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    status.innerHTML = '브라우저에서 GitHub 페이지를 엽니다. 아무 일도 일어나지 않으면 <a href="' + url + '" rel="noopener" target="_blank">요청을 직접 열어 주세요</a>.';

    var w = window.open(url, '_blank', 'noopener');
    if (!w) { window.location.href = url; }
  });
})();
