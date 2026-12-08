/* World Pay Desk — contact form
   Builds a prefilled public issue on the site's tracker. Nothing leaves the browser until the
   visitor submits on GitHub, and nothing personal is collected by the page itself. */
(function () {
  'use strict';

  var form = document.getElementById('contact-form');
  if (!form) { return; }

  var REPO = 'https://github.com/uae-desk/uae-guide/issues/new';
  var status = document.getElementById('form-status');

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var topic = document.getElementById('topic').value;
    var page = document.getElementById('page').value.trim();
    var message = document.getElementById('message').value.trim();

    if (message.length < 10) {
      status.textContent = 'Please describe the issue in at least a sentence or two.';
      return;
    }

    var labels = {
      rate: 'out-of-date rate',
      calc: 'calculation',
      tool: 'calculator request',
      broken: 'broken link',
      other: 'general'
    };
    var titles = {
      rate: 'Rate check: ',
      calc: 'Calculation check: ',
      tool: 'Calculator request: ',
      broken: 'Broken page: ',
      other: 'Message: '
    };

    var subject = (titles[topic] || 'Message: ') +
      (page ? page : message.split('\n')[0].slice(0, 60));

    var body = message + '\n\n---\n' +
      'Topic: ' + (labels[topic] || 'general') + '\n' +
      (page ? 'Page: ' + page + '\n' : '') +
      'Sent from: uae-desk.github.io/uae-guide/global/contact.html\n';

    var url = REPO + '?title=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    status.innerHTML = 'Opening GitHub in a new tab. If nothing happens, <a href="' + url + '" rel="noopener" target="_blank">open the request directly</a>.';

    var w = window.open(url, '_blank', 'noopener');
    if (!w) { window.location.href = url; }
  });
})();
