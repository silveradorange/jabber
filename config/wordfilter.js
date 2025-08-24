const Filter = require('bad-words');

class CustomFilter extends Filter {
    constructor() {
        super();    
        
        // Remove common swear words from filter
        this.removeWords(
            'hell',
            'damn',
            'shit',
            'fuck',
            'ass',
            'asshole',
            'bastard',
            'crap',
            'piss'
            // Add other allowed words
        );

        // Add custom slur replacement function
        this.replaceRegex = /[A-Za-z0-9가-힣_]/g;
        this.replaceFunction = (match) => '#';
    }
}

module.exports = CustomFilter;